import mongoose, { Schema, model, Document } from "mongoose";
import { OTP_TTL_MS } from "@/lib/otp";

/**
 * A temporary registration record created BEFORE the real User document.
 *
 * The registration flow is now pre-verification: a user who submits the
 * registration form gets a PendingRegistration + a hashed OTP send to their
 * email. The real `User` document (and anything that relies on it) is only
 * created after the OTP is successfully verified.
 *
 * This guarantees that:
 *  - An unverified email is NOT treated as a registered user.
 *  - Closing the browser before verification never creates an account.
 *  - An expired/never-verified pending registration can be discarded and the
 *    same email may register again.
 *
 * Only hashed OTPs are stored (HMAC-SHA256, see @/lib/otp). The plain-text
 * password is stored hashed (bcrypt) via `hashedPassword`.
 */
export interface IRegistrationData {
  fullName: string;
  governorate?: string;
  refereeGrade?: string;
  fileNumber?: string;
  birthDate?: string;
  belt?: string;
  region?: string;
  cardSeason?: string;
  renewalDate?: string;
}

export interface IPendingRegistration extends Document {
  /** Lower-cased, trimmed email used as the lookup key for OTP verify/resend. */
  email: string;
  /** All form data captured at registration time, reused to create the User. */
  registrationData: IRegistrationData;
  /** bcrypt hash of the plain-text password supplied at registration time. */
  hashedPassword: string;
  /** HMAC-SHA256 hash of the 6-digit OTP. Never store the plain code. */
  hashedOtp: string;
  /** When the current OTP expires (5–10 minutes). Also drives the TTL index. */
  otpExpiresAt: Date;
  /** Failed verification attempts so far (server-side rate limiting). */
  verificationAttempts: number;
  /** How many times an OTP has been (re)sent for this registration. */
  resendCount: number;
  /** Last time an OTP was sent — used for resend cooldown. */
  lastSentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PendingRegistrationSchema = new Schema<IPendingRegistration>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    registrationData: {
      fullName: { type: String, required: true, trim: true },
      governorate: { type: String },
      refereeGrade: { type: String },
      fileNumber: { type: String, trim: true },
      birthDate: { type: String },
      belt: { type: String, trim: true },
      region: { type: String, trim: true },
      cardSeason: { type: String, trim: true },
      renewalDate: { type: String },
    },
    hashedPassword: { type: String, required: true },
    hashedOtp: { type: String, required: true },
    otpExpiresAt: { type: Date, required: true },
    verificationAttempts: { type: Number, default: 0 },
    resendCount: { type: Number, default: 0 },
    lastSentAt: { type: Date },
  },
  { timestamps: true, collection: "pending_registrations" },
);

// Automatic cleanup — MongoDB TTL index removes expired/abandoned pending
// registrations. The index respects the LAST written `otpExpiresAt` (which is
// refreshed each time an OTP is resent), so a pending registration is removed
// shortly after its latest OTP expires. This is a server-side safety net in
// addition to the explicit cleanup performed by the auth handlers.
PendingRegistrationSchema.index(
  { otpExpiresAt: 1 },
  { expireAfterSeconds: Math.ceil(OTP_TTL_MS / 1000) },
);

let PendingRegistration: mongoose.Model<IPendingRegistration>;

try {
  PendingRegistration =
    (mongoose.models.PendingRegistration as mongoose.Model<IPendingRegistration>) ||
    mongoose.model<IPendingRegistration>("PendingRegistration");
} catch {
  try {
    PendingRegistration = model<IPendingRegistration>(
      "PendingRegistration",
      PendingRegistrationSchema,
    );
  } catch {
    // ignore in browser environment
  }
}

export { PendingRegistration };
