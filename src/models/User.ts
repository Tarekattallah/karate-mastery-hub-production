import mongoose, { Schema, model, Document } from "mongoose";

export type UserRole = "admin" | "student";

export interface IUser extends Document {
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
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
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["admin", "student"], required: true, default: "student" },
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
