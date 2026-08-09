import mongoose, { Schema, model, Document } from "mongoose";

export type UserRole = "superadmin" | "admin" | "referee";
export type AuthProvider = "email" | "google";
export type AccountStatus =
  | "Draft"
  | "EmailVerified"
  | "PendingDocuments"
  | "AIProcessing"
  | "PendingAdminReview"
  | "Approved"
  | "Rejected"
  | "NeedMoreDocuments"
  | "Suspended";

export interface IUser extends Document {
  fullName: string;
  email: string;
  passwordHash?: string;
  role: UserRole;
  provider: AuthProvider;
  googleId?: string;
  emailVerified: boolean;
  sessionVersion: number;
  accountActive: boolean;
  accountStatus: AccountStatus;
  fileNumber?: string;
  birthDate?: Date;
  belt?: string;
  region?: string;
  cardSeason?: string;
  renewalDate?: Date;
  verificationCodeHash?: string;
  verificationCodeExpiresAt?: Date;
  verificationAttempts?: number;
  verificationLastSentAt?: Date;
  resetCodeHash?: string;
  resetCodeExpiresAt?: Date;
  resetAttempts?: number;
  resetLastSentAt?: Date;
  governorate?: string;
  refereeGrade?: string;
  rejectionReason?: string;
  lastActive?: Date;
  lastDigestSentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: "" },
    role: {
      type: String,
      enum: ["superadmin", "admin", "referee"],
      required: true,
      default: "referee",
    },
    provider: { type: String, enum: ["email", "google"], default: "email" },
    googleId: { type: String, sparse: true },
    emailVerified: { type: Boolean, default: false },
    sessionVersion: { type: Number, default: 0 },
    accountActive: { type: Boolean, default: false },
    accountStatus: {
      type: String,
      enum: [
        "Draft",
        "EmailVerified",
        "PendingDocuments",
        "AIProcessing",
        "PendingAdminReview",
        "Approved",
        "Rejected",
        "NeedMoreDocuments",
        "Suspended",
      ],
      default: "Draft",
      index: true,
    },
    fileNumber: { type: String, sparse: true },
    birthDate: { type: Date },
    belt: { type: String },
    region: { type: String },
    cardSeason: { type: String },
    renewalDate: { type: Date },
    verificationCodeHash: { type: String },
    verificationCodeExpiresAt: { type: Date },
    verificationAttempts: { type: Number, default: 0 },
    verificationLastSentAt: { type: Date },
    resetCodeHash: { type: String },
    resetCodeExpiresAt: { type: Date },
    resetAttempts: { type: Number, default: 0 },
    resetLastSentAt: { type: Date },
    governorate: { type: String },
    refereeGrade: { type: String },
    rejectionReason: { type: String },
    lastActive: { type: Date },
    lastDigestSentAt: { type: Date },
  },
  { timestamps: true, collection: "users" },
);

let User: any = null;

try {
  User = (mongoose?.models?.User as mongoose.Model<IUser>) || mongoose.model<IUser>("User");
} catch {
  try {
    User = model<IUser>("User", UserSchema);
  } catch {
    // ignore in browser environment
  }
}

export { User };
