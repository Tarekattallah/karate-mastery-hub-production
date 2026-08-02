import mongoose, { Schema, model, Document } from "mongoose";

export type LogAction =
  | "login"
  | "logout"
  | "register"
  | "exam_attempt"
  | "exam_training"
  | "create_referee"
  | "update_referee"
  | "delete_referee"
  | "send_feedback"
  | "delete_log"
  | "verification_approve"
  | "verification_reject"
  | "verification_request_documents"
  | "verification_suspend"
  | "verification_reactivate"
  | "verification_note"
  | "verification_export"
  | "other";

export interface IActivityLog extends Document {
  userId: string;
  userFullName: string;
  userEmail: string;
  userRole: "admin" | "referee";
  action: LogAction;
  details: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  oldStatus?: string;
  newStatus?: string;
  createdAt: Date;
}

const ActivityLogSchema = new Schema<IActivityLog>(
  {
    userId: { type: String, required: true },
    userFullName: { type: String, required: true },
    userEmail: { type: String, required: true },
    userRole: { type: String, enum: ["admin", "referee"], required: true },
    action: { type: String, required: true },
    details: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed },
    ipAddress: { type: String },
    userAgent: { type: String },
    oldStatus: { type: String },
    newStatus: { type: String },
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
