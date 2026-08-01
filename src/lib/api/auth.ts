import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { User } from "@/models/User";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { setSessionCookie, getServerSessionCookie, clearSessionCookie } from "@/lib/session-cookie";

export const getCurrentUser = createServerFn({ method: "GET" }).handler(async () => {
  const token = await getServerSessionCookie();
  if (!token?.userId) return { user: null };

  try {
    const { conn } = await getMongoose();
    const user = await User.findById(token.userId).select("_id email fullName role");
    if (!user) return { user: null };
    return {
      user: {
        userId: user._id.toString(),
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    };
  } catch {
    return { user: null };
  }
});

export const register = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (
      !data?.fullName ||
      typeof data.fullName !== "string" ||
      data.fullName.length < 3 ||
      data.fullName.length > 60
    ) {
      throw new Error("Full name must be between 3 and 60 characters");
    }
    if (!data?.email || typeof data.email !== "string" || !data.email.includes("@")) {
      throw new Error("Valid email is required");
    }
    if (!data?.password || typeof data.password !== "string" || data.password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }
    if (!/[A-Z]/.test(data.password)) {
      throw new Error("Password must contain at least one uppercase letter");
    }
    if (!/[a-z]/.test(data.password)) {
      throw new Error("Password must contain at least one lowercase letter");
    }
    if (!/\d/.test(data.password)) {
      throw new Error("Password must contain at least one number");
    }
    if (data.password !== data.confirm) {
      throw new Error("Passwords do not match");
    }
    return input;
  })
  .handler(async ({ data }) => {
    const { fullName, email, password, governorate, refereeGrade } = data as {
      fullName: string;
      email: string;
      password: string;
      confirm: string;
      governorate?: string;
      refereeGrade?: string;
    };

    const { conn } = await getMongoose();
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new Error("An account with this email already exists.");
    }

    const passwordHash = await hashPassword(password);

    const user = new User({
      fullName: fullName.trim(),
      email: normalizedEmail,
      passwordHash,
      role: "student",
      governorate: governorate || undefined,
      refereeGrade: refereeGrade || undefined,
    });

    await user.save();

    await setSessionCookie(user._id.toString());

    return {
      userId: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    };
  });

export const login = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.email || typeof data.email !== "string" || !data.email.includes("@")) {
      throw new Error("Valid email is required");
    }
    if (!data?.password || typeof data.password !== "string" || data.password.length === 0) {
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

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      throw new Error("Invalid email or password.");
    }

    await setSessionCookie(user._id.toString());

    return {
      userId: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    };
  });

export const logout = createServerFn({ method: "POST" }).handler(async () => {
  await clearSessionCookie();
  return { success: true };
});
