import mongoose, { Schema, model, Document } from "mongoose";

export type UserRole = "admin" | "student";
export type AuthProvider = "email" | "google";

export interface IUser extends Document {
  fullName: string;
  email: string;
  passwordHash?: string;
  role: UserRole;
  provider: AuthProvider;
  googleId?: string;
  emailVerified: boolean;
  sessionVersion: number;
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
  lastActive?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: "" },
    role: { type: String, enum: ["admin", "student"], required: true, default: "student" },
    provider: { type: String, enum: ["email", "google"], default: "email" },
    googleId: { type: String, sparse: true },
    emailVerified: { type: Boolean, default: false },
    sessionVersion: { type: Number, default: 0 },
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
    lastActive: { type: Date },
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

