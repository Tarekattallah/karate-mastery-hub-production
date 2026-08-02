import mongoose, { Schema, model, Document } from "mongoose";

export type LogAction =
  | "login"
  | "logout"
  | "register"
  | "exam_attempt"
  | "exam_training"
  | "create_student"
  | "update_student"
  | "delete_student"
  | "send_feedback"
  | "delete_log"
  | "other";

export interface IActivityLog extends Document {
  userId: string;
  userFullName: string;
  userEmail: string;
  userRole: "admin" | "student";
  action: LogAction;
  details: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const ActivityLogSchema = new Schema<IActivityLog>(
  {
    userId: { type: String, required: true },
    userFullName: { type: String, required: true },
    userEmail: { type: String, required: true },
    userRole: { type: String, enum: ["admin", "student"], required: true },
    action: { type: String, required: true },
    details: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true, collection: "activity_logs" },
);

let ActivityLog: any = null;

try {
  ActivityLog =
    (mongoose?.models?.ActivityLog as mongoose.Model<IActivityLog>) ||
    mongoose.model<IActivityLog>("ActivityLog");
} catch {
  try {
    ActivityLog = model<IActivityLog>("ActivityLog", ActivityLogSchema);
  } catch {
    // ignore in browser environment
  }
}

export { ActivityLog };
