import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { User, type IUser } from "@/models/User";
import {
  PendingRegistration,
  type IPendingRegistration,
  type IRegistrationData,
} from "@/models/PendingRegistration";
import { hashPassword, verifyPassword } from "@/lib/auth";
import {
  setSessionCookie,
  getServerSessionCookie,
  clearSessionCookie,
  setOAuthStateCookie,
  getOAuthStateCookie,
  clearOAuthStateCookie,
} from "@/lib/session-cookie";
import {
  generateOtp,
  hashOtp,
  verifyOtp,
  isOtpExpired,
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
} from "@/lib/otp";
import { sendEmail, logDevOtp, verificationEmailHtml, resetPasswordEmailHtml } from "@/lib/email";
import { isAdminRole } from "@/lib/rbac";
import { emitAuditLog } from "@/lib/audit-log-service";

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

type AuthInput = Record<string, unknown>;

/**
 * Backward compatibility: users created before the `emailVerified` field existed
 * have `undefined` and are treated as verified. Only an explicit `false` requires
 * email verification.
 */
function isVerified(user: Pick<IUser, "emailVerified">): boolean {
  return user.emailVerified !== false;
}

function publicUser(user: IUser) {
  return {
    userId: user._id.toString(),
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    emailVerified: isVerified(user),
    accountStatus: user.accountStatus || "PendingAdminReview",
    accountActive: user.accountActive ?? user.accountStatus === "Approved",
  };
}

async function issueSession(user: IUser, version?: number) {
  await setSessionCookie(user._id.toString(), version ?? user.sessionVersion ?? 0);
  return publicUser(user);
}

// ---------------------------------------------------------------------------
// Pending-registration OTP helpers (pre-verification model)
//
// A user who submits the registration form gets a `PendingRegistration` record
// plus a hashed OTP emailed to them. The real `User` document is only created
// after the OTP is successfully verified (see `verifyEmail`). This keeps
// unverified emails out of the `users` collection and lets the same email
// register again if the OTP is never verified or expires.
// ---------------------------------------------------------------------------

/** Always returns the CURRENT expiry (last OTP send + TTL). */
function pendingOtpExpiry(): Date {
  return new Date(Date.now() + 10 * 60 * 1000);
}

/**
 * Generates a fresh OTP, stores its hash on the pending registration, and
 * emails the code. Handles resend cooldown, resend counting, and the
 * "not configured" development fallback exactly like the old User-based flow.
 */
async function sendPendingVerificationEmail(
  pending: IPendingRegistration,
): Promise<"sent" | "unconfigured"> {
  const code = await generateOtp();
  const codeHash = await hashOtp(code);
  const now = Date.now();

  pending.hashedOtp = codeHash;
  pending.otpExpiresAt = pendingOtpExpiry();
  pending.verificationAttempts = 0;
  pending.resendCount = (pending.resendCount ?? 0) + 1;
  pending.lastSentAt = new Date(now);
  await pending.save();

  const result = await sendEmail({
    to: pending.email,
    subject: "Verify your email — Karate Learning Platform",
    html: verificationEmailHtml(code, pending.registrationData.fullName),
    text: `Your email verification code is ${code}. It expires in 10 minutes. Check your email to verify your new account.`,
  });

  if (result.ok === false && result.reason === "not_configured") {
    if (process.env.NODE_ENV !== "production") {
      // Development fallback: log the OTP to the server console for testing.
      logDevOtp(pending.email, code, "Email verification");
    }
    return "unconfigured";
  }

  if (result.ok === false && result.reason === "smtp_failed") {
    console.error(`[email] SMTP failed for ${pending.email}: ${result.error}`);
    // The OTP is always sent to the user's email address. Never fall back to
    // the console for a configured-but-failing sender — the user must receive
    // the code. This is the production-ready behavior.
    throw new Error("Failed to send the verification email. Please try again later.");
  }

  return "sent";
}

/**
 * Deletes any expired pending registration for the email so cleanup is
 * immediate (in addition to the MongoDB TTL index). Returns true if it removed
 * one. Never throws if none exists.
 */
async function cleanupExpiredPendingRegistration(email: string): Promise<boolean> {
  const { conn } = await getMongoose();
  const pending = await PendingRegistration.findOne({ email });
  if (!pending) return false;
  if (isOtpExpired(pending.otpExpiresAt)) {
    await pending.deleteOne();
    return true;
  }
  return false;
}

async function sendResetCode(user: IUser): Promise<"sent" | "unconfigured"> {
  const code = await generateOtp();
  const codeHash = await hashOtp(code);
  const now = Date.now();

  user.resetCodeHash = codeHash;
  user.resetCodeExpiresAt = new Date(now + 10 * 60 * 1000);
  user.resetAttempts = 0;
  user.resetLastSentAt = new Date(now);
  await user.save();

  const result = await sendEmail({
    to: user.email,
    subject: "Reset your password — Karate Learning Platform",
    html: resetPasswordEmailHtml(code),
    text: `Your password reset code is ${code}. It expires in 10 minutes.`,
  });

  if (result.ok === false && result.reason === "not_configured") {
    if (process.env.NODE_ENV !== "production") {
      logDevOtp(user.email, code, "Password reset");
    }
    return "unconfigured";
  }

  if (result.ok === false && result.reason === "smtp_failed") {
    console.error(`[email] SMTP failed for ${user.email}: ${result.error}`);
    // The OTP is always sent to the user's email address. Never fall back to
    // the console for a configured-but-failing sender — the user must receive
    // the code. This is the production-ready behavior.
    throw new Error("Failed to send the verification email. Please try again later.");
  }

  return "sent";
}

// ---------------------------------------------------------------------------
// Session / current user
// ---------------------------------------------------------------------------

export const getCurrentUser = createServerFn({ method: "GET" }).handler(async () => {
  const token = await getServerSessionCookie();
  if (!token?.userId) return { user: null };

  try {
    const { conn } = await getMongoose();
    const user = await User.findById(token.userId).select(
      "_id email fullName role emailVerified sessionVersion accountStatus",
    );
    if (!user) return { user: null };

    const tokenVersion = token.version ?? 0;
    const currentVersion = (user.sessionVersion ?? 0) as number;
    if (tokenVersion !== currentVersion) return { user: null };

    if (user.accountStatus !== "Approved" && !isAdminRole(user.role)) {
      return {
        user: publicUser(user as IUser),
        accountStatus: user.accountStatus || "PendingAdminReview",
        accessBlocked: true,
      };
    }

    return { user: publicUser(user as IUser) };
  } catch {
    return { user: null };
  }
});

// ---------------------------------------------------------------------------
// Register / Login with OTP verification gate
// ---------------------------------------------------------------------------

export const register = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as AuthInput;
    const fullName = data.fullName;
    const email = data.email;
    const password = data.password;
    const confirm = data.confirm;
    if (typeof fullName !== "string" || fullName.length < 3 || fullName.length > 60) {
      throw new Error("Full name must be between 3 and 60 characters");
    }
    if (typeof email !== "string" || !email.endsWith("@gmail.com")) {
      throw new Error("Only Gmail addresses are allowed");
    }
    if (typeof password !== "string" || password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }
    if (!/[A-Z]/.test(password)) {
      throw new Error("Password must contain at least one uppercase letter");
    }
    if (!/[a-z]/.test(password)) {
      throw new Error("Password must contain at least one lowercase letter");
    }
    if (!/\d/.test(password)) {
      throw new Error("Password must contain at least one number");
    }
    if (password !== confirm) {
      throw new Error("Passwords do not match");
    }
    return input;
  })
  .handler(async ({ data }) => {
    const {
      fullName,
      email,
      password,
      confirm,
      governorate,
      refereeGrade,
      fileNumber,
      birthDate,
      belt,
      region,
      cardSeason,
      renewalDate,
    } = data as {
      fullName: string;
      email: string;
      password: string;
      confirm: string;
      governorate?: string;
      refereeGrade?: string;
      fileNumber?: string;
      birthDate?: string;
      belt?: string;
      region?: string;
      cardSeason?: string;
      renewalDate?: string;
    };

    const { conn } = await getMongoose();
    const normalizedEmail = email.toLowerCase().trim();

    // Duplicate-email rule: reject ONLY if a real (verified) User already
    // exists. A pending registration that is expired or was never verified is
    // NOT considered registered, and may be reused/overwritten.
    const existingVerifiedUser = await User.findOne({ email: normalizedEmail });
    if (existingVerifiedUser && isVerified(existingVerifiedUser as IUser)) {
      throw new Error("An account with this email already exists.");
    }

    const passwordHash = await hashPassword(password);

    // Store the submission as a temporary pending registration (pre-verification).
    // No User document is created and no account is marked as registered here.
    const registrationData: IRegistrationData = {
      fullName: fullName.trim(),
      governorate: governorate || undefined,
      refereeGrade: refereeGrade || undefined,
      fileNumber: fileNumber ? fileNumber.trim() : undefined,
      birthDate: birthDate || undefined,
      belt: belt ? belt.trim() : undefined,
      region: region ? region.trim() : undefined,
      cardSeason: cardSeason ? cardSeason.trim() : undefined,
      renewalDate: renewalDate || undefined,
    };

    // Delete any previous (possibly expired) pending registration for this email.
    const previous = await PendingRegistration.findOne({ email: normalizedEmail });
    if (previous) {
      await previous.deleteOne();
    }

    // Generate + hash the OTP BEFORE persisting the pending registration so a
    // failure to send the OTP means no record is left behind.
    const code = await generateOtp();
    const codeHash = await hashOtp(code);

    const pending = new PendingRegistration({
      email: normalizedEmail,
      registrationData,
      hashedPassword: passwordHash,
      hashedOtp: codeHash,
      otpExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      verificationAttempts: 0,
      resendCount: 1,
      lastSentAt: new Date(),
    });
    await pending.save();

    await emitAuditLog({
      userId: pending._id.toString(),
      performedByRole: "referee",
      action: "registration_started",
      category: "authentication",
      description: `Registration started for ${fullName.trim()} (${normalizedEmail})`,
      requestId: pending._id.toString(),
      afterData: { email: normalizedEmail, fullName: fullName.trim() },
    });

    const result = await sendEmail({
      to: normalizedEmail,
      subject: "Verify your email — Karate Learning Platform",
      html: verificationEmailHtml(code, registrationData.fullName),
      text: `Your email verification code is ${code}. It expires in 10 minutes. Verify your email to create your account.`,
    });

    if (result.ok === false && result.reason === "not_configured") {
      if (process.env.NODE_ENV !== "production") {
        logDevOtp(normalizedEmail, code, "Email verification");
      }
      // The pending registration stores the hashed OTP, so the user can still
      // complete verification. Return unconfigured so the client shows the OTP
      // step (the code was logged to the console in dev).
      return { needsVerification: true, emailConfigured: false as const };
    }

    if (result.ok === false && result.reason === "smtp_failed") {
      console.error(`[email] SMTP failed for ${normalizedEmail}: ${result.error}`);
      throw new Error("Failed to send the verification email. Please try again later.");
    }

    return { needsVerification: true, emailConfigured: true as const };
  });

export const login = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as AuthInput;
    const email = data.email;
    const password = data.password;
    if (typeof email !== "string" || !email.includes("@")) {
      throw new Error("Valid email is required");
    }
    if (typeof password !== "string" || password.length === 0) {
      throw new Error("Password is required");
    }
    return input;
  })
  .handler(async ({ data }) => {
    const { email, password } = data as { email: string; password: string };
    const { conn } = await getMongoose();
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      throw new Error("Invalid email or password.");
    }

    // Google-only accounts have no password. Treat as invalid credentials.
    if (!user.passwordHash) {
      throw new Error("Invalid email or password.");
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      throw new Error("Invalid email or password.");
    }

    // A real User with emailVerified !== true should not exist under the
    // pre-verification model (accounts are only created after verification).
    // Treat it as an invalid credential rather than silently re-verifying.
    if (!isVerified(user)) {
      throw new Error("Invalid email or password.");
    }

    const accountStatus = user.accountStatus || "PendingAdminReview";
    if (accountStatus !== "Approved" && !isAdminRole(user.role)) {
      return {
        user: publicUser(user as IUser),
        needsVerification: false,
        accountStatus,
        accessBlocked: true,
      };
    }

    await emitAuditLog({
      userId: user._id.toString(),
      performedByRole: isAdminRole(user.role) ? "admin" : "referee",
      action: "login_success",
      category: "authentication",
      description: `User signed in (${user.email})`,
    });

    await issueSession(user as IUser);
    return { user: publicUser(user as IUser), needsVerification: false };
  });

// ---------------------------------------------------------------------------
// Email verification
// ---------------------------------------------------------------------------

export const verifyEmail = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as AuthInput;
    const email = data.email;
    const code = data.code;
    if (typeof email !== "string" || email.length === 0) throw new Error("Email is required");
    if (typeof code !== "string" || code.length !== OTP_LENGTH) {
      throw new Error(`Verification code must be ${OTP_LENGTH} digits`);
    }
    return input;
  })
  .handler(async ({ data }) => {
    const { email, code } = data as { email: string; code: string };
    const { conn } = await getMongoose();
    const normalizedEmail = email.toLowerCase().trim();

    // If a real (verified) User already exists, they are already registered.
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser && isVerified(existingUser as IUser)) {
      await issueSession(existingUser as IUser);
      return { user: publicUser(existingUser as IUser), needsVerification: false };
    }

    // Nothing to verify if there is no pending registration.
    const pending = await PendingRegistration.findOne({ email: normalizedEmail });
    if (!pending) {
      throw new Error("No registration in progress. Please register to receive a code.");
    }

    // Expired OTP → remove the pending registration and ask the user to re-register.
    if (isOtpExpired(pending.otpExpiresAt)) {
      await pending.deleteOne();
      throw new Error("This verification code has expired. Please register again.");
    }

    const attempts = pending.verificationAttempts ?? 0;
    if (attempts >= OTP_MAX_ATTEMPTS) {
      await pending.deleteOne();
      throw new Error("Too many incorrect attempts. Please register again.");
    }

    const valid = await verifyOtp(code, pending.hashedOtp);
    if (!valid) {
      pending.verificationAttempts = attempts + 1;
      await pending.save();
      const remaining = OTP_MAX_ATTEMPTS - (attempts + 1);
      throw new Error(
        remaining > 0
          ? `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Too many incorrect attempts. Please register again.",
      );
    }

    // Success: create the real User account from the pending registration data.
    //
    // Under the pre-verification model no unverified User should exist for this
    // email. However, legacy accounts created before this refactor (or a
    // concurrent write) may still have a leftover `User` with emailVerified
    // !== true. Its unique `email` index would otherwise throw an E11000
    // duplicate-key error when we create the verified account below. Delete
    // that leftover first so verification always succeeds.
    if (existingUser && !isVerified(existingUser as IUser)) {
      await existingUser.deleteOne();
    }

    const reg = pending.registrationData;
    const user = new User({
      fullName: reg.fullName,
      email: pending.email,
      passwordHash: pending.hashedPassword,
      role: "referee",
      governorate: reg.governorate || undefined,
      refereeGrade: reg.refereeGrade || undefined,
      fileNumber: reg.fileNumber || undefined,
      birthDate: reg.birthDate ? new Date(reg.birthDate) : undefined,
      belt: reg.belt || undefined,
      region: reg.region || undefined,
      cardSeason: reg.cardSeason || undefined,
      renewalDate: reg.renewalDate ? new Date(reg.renewalDate) : undefined,
      provider: "email",
      emailVerified: true,
      accountStatus: "EmailVerified",
      sessionVersion: 0,
    });
    await user.save();

    // Delete the temporary pending registration — the email is now registered.
    await pending.deleteOne();

    await emitAuditLog({
      userId: user._id.toString(),
      performedByRole: "referee",
      action: "email_verified",
      category: "authentication",
      description: `Email verified and account created for ${user.email}`,
      requestId: pending._id?.toString(),
    });

    await issueSession(user as IUser);

    const accountStatus = user.accountStatus || "PendingAdminReview";
    if (accountStatus !== "Approved" && !isAdminRole(user.role)) {
      return {
        user: publicUser(user as IUser),
        needsVerification: false,
        accountStatus,
        accessBlocked: true,
      };
    }

    return { user: publicUser(user as IUser), needsVerification: false };
  });

export const resendVerification = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as AuthInput;
    const email = data.email;
    if (typeof email !== "string" || email.length === 0) throw new Error("Email is required");
    return input;
  })
  .handler(async ({ data }) => {
    const { email } = data as { email: string };
    const { conn } = await getMongoose();
    const normalizedEmail = email.toLowerCase().trim();

    // If the email already belongs to a real verified User, there is nothing
    // to re-verify.
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser && isVerified(existingUser as IUser)) {
      return { sent: true, message: "Email is already verified." };
    }

    // There must be an in-progress (unexpired) pending registration to resend.
    const pending = await PendingRegistration.findOne({ email: normalizedEmail });
    if (!pending) {
      throw new Error("No registration in progress. Please register to receive a code.");
    }

    // Expired OTP → remove it so the user may register again cleanly.
    if (isOtpExpired(pending.otpExpiresAt)) {
      await pending.deleteOne();
      throw new Error("This verification code has expired. Please register again.");
    }

    // Resend cooldown
    if (pending.lastSentAt) {
      const elapsed = Date.now() - new Date(pending.lastSentAt).getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const wait = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
        throw new Error(`Please wait ${wait}s before requesting a new code.`);
      }
    }

    await sendPendingVerificationEmail(pending);
    return { sent: true, message: "A new verification code has been sent." };
  });

// ---------------------------------------------------------------------------
// Forgot / reset password
// ---------------------------------------------------------------------------

export const forgotPassword = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as AuthInput;
    const email = data.email;
    if (typeof email !== "string" || email.length === 0) throw new Error("Email is required");
    return input;
  })
  .handler(async ({ data }) => {
    const { email } = data as { email: string };
    const { conn } = await getMongoose();
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail });
    // Do not reveal whether the account exists.
    if (!user) {
      return { sent: true };
    }

    if (!user.passwordHash) {
      // Google-only account: cannot reset a password.
      return { sent: true };
    }

    if (user.resetLastSentAt) {
      const elapsed = Date.now() - new Date(user.resetLastSentAt).getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const wait = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
        throw new Error(`Please wait ${wait}s before requesting another reset code.`);
      }
    }

    await sendResetCode(user as IUser);
    return { sent: true };
  });

export const resetPassword = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as AuthInput;
    const email = data.email;
    const code = data.code;
    const password = data.password;
    if (typeof email !== "string" || email.length === 0) throw new Error("Email is required");
    if (typeof code !== "string" || code.length !== OTP_LENGTH) {
      throw new Error(`Reset code must be ${OTP_LENGTH} digits`);
    }
    if (typeof password !== "string" || password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }
    if (!/[A-Z]/.test(password)) {
      throw new Error("Password must contain at least one uppercase letter");
    }
    if (!/[a-z]/.test(password)) {
      throw new Error("Password must contain at least one lowercase letter");
    }
    if (!/\d/.test(password)) {
      throw new Error("Password must contain at least one number");
    }
    return input;
  })
  .handler(async ({ data }) => {
    const { email, code, password } = data as { email: string; code: string; password: string };
    const { conn } = await getMongoose();
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) throw new Error("Invalid or expired reset code.");

    if (!user.resetCodeHash || !user.resetCodeExpiresAt) {
      throw new Error("No reset code was requested. Please request a new code.");
    }

    if (isOtpExpired(user.resetCodeExpiresAt)) {
      throw new Error("This reset code has expired. Please request a new code.");
    }

    const attempts = user.resetAttempts ?? 0;
    if (attempts >= OTP_MAX_ATTEMPTS) {
      throw new Error("Too many incorrect attempts. Please request a new code.");
    }

    const valid = await verifyOtp(code, user.resetCodeHash);
    if (!valid) {
      user.resetAttempts = attempts + 1;
      await user.save();
      const remaining = OTP_MAX_ATTEMPTS - (attempts + 1);
      throw new Error(
        remaining > 0
          ? `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Too many incorrect attempts. Please request a new code.",
      );
    }

    const passwordHash = await hashPassword(password);
    user.passwordHash = passwordHash;
    user.provider = "email";

    // Remove all reset OTP data.
    user.resetCodeHash = undefined;
    user.resetCodeExpiresAt = undefined;
    user.resetAttempts = undefined;
    user.resetLastSentAt = undefined;

    // Invalidate all existing sessions (logout from all devices).
    user.sessionVersion = (user.sessionVersion ?? 0) + 1;

    await user.save();

    return { success: true };
  });

// ---------------------------------------------------------------------------
// Logout
// ---------------------------------------------------------------------------

export const logout = createServerFn({ method: "POST" }).handler(async () => {
  await clearSessionCookie();
  return { success: true };
});

// ---------------------------------------------------------------------------
// Google OAuth
// ---------------------------------------------------------------------------

function getGoogleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    return null;
  }
  return { clientId, clientSecret, redirectUri };
}

export const getGoogleAuthUrl = createServerFn({ method: "GET" }).handler(async () => {
  const config = getGoogleConfig();
  if (!config) {
    return { url: null, error: "Google sign-in is not configured." };
  }

  // Generate a random state for CSRF protection and store it in an HttpOnly cookie.
  const crypto = await import("node:crypto");
  const state = crypto.randomBytes(32).toString("hex");
  await setOAuthStateCookie(state);

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    prompt: "select_account",
    state,
    access_type: "online",
    include_granted_scopes: "false",
  });

  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` };
});

export const googleCallback = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as AuthInput;
    const code = data.code;
    const state = data.state;
    if (typeof code !== "string" || code.length === 0) throw new Error("Missing OAuth code");
    if (typeof state !== "string" || state.length === 0) throw new Error("Missing OAuth state");
    return input;
  })
  .handler(async ({ data }) => {
    const { code, state } = data as { code: string; state: string };

    const config = getGoogleConfig();
    if (!config) {
      throw new Error("Google sign-in is not configured.");
    }

    // Validate OAuth state to prevent CSRF.
    const expectedState = await getOAuthStateCookie();
    if (!expectedState || expectedState !== state) {
      throw new Error("Invalid OAuth state. Please try again.");
    }
    await clearOAuthStateCookie();

    // Exchange the authorization code for tokens.
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      const body = await tokenRes.text();
      console.error(`[google-oauth] Token exchange failed ${tokenRes.status}: ${body}`);
      throw new Error("Google sign-in failed. Please try again.");
    }

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      id_token?: string;
    };

    // Fetch the user's Google profile. Access token is used only for this call
    // and is never stored.
    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token ?? ""}` },
    });

    if (!profileRes.ok) {
      throw new Error("Could not fetch your Google profile. Please try again.");
    }

    const profile = (await profileRes.json()) as {
      sub: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email || profile.email_verified !== true) {
      throw new Error("Your Google account must have a verified email to sign in.");
    }

    const { conn } = await getMongoose();
    const normalizedEmail = profile.email.toLowerCase().trim();

    let user = await User.findOne({ email: normalizedEmail });

    if (user) {
      if (!user.googleId) {
        // Link existing account with the Google account and mark it verified.
        user.googleId = profile.sub;
        user.provider = "google";
        user.emailVerified = true;
        if (!user.fullName && profile.name) user.fullName = profile.name;
        await user.save();
      } else if (user.googleId !== profile.sub) {
        // The email is already linked to a different Google account.
        throw new Error("This email is already linked to another Google account.");
      }
    } else {
      // Create a new Google account.
      user = new User({
        fullName: profile.name || normalizedEmail.split("@")[0],
        email: normalizedEmail,
        role: "referee",
        provider: "google",
        googleId: profile.sub,
        emailVerified: true,
        accountStatus: "PendingDocuments",
        sessionVersion: 0,
      });
      await user.save();
    }

    await issueSession(user as IUser);
    return {
      user: publicUser(user as IUser),
      needsVerification: false,
      accessBlocked: user.accountStatus !== "Approved" && !isAdminRole(user.role),
    };
  });
