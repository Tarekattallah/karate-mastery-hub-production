import mongoose, { Schema, model, Document } from "mongoose";

/**
 * Enterprise audit log. Append-only — records are created once and are NEVER
 * edited or deleted through the application. This is an immutable source of
 * truth for every important action across authentication, verification,
 * administration and user actions.
 *
 * This is a SEPARATE collection from the legacy `ActivityLog` (collection
 * `activity_logs`), which is preserved intact for backward compatibility.
 */
export type AuditCategory =
  "authentication" | "verification" | "administration" | "user_action" | "system";

export type AuditActorRole = "admin" | "superadmin" | "referee" | "system";

export interface IAuditLog extends Document {
  /** The user the action relates to (may be undefined for system events). */
  userId?: string;
  /** The actor who performed the action (admin id / self / undefined for system). */
  performedBy?: string;
  /** Role of the actor. */
  performedByRole: AuditActorRole;
  /** Stable machine-readable action key (e.g. `registration_started`). */
  action: string;
  /** Coarse category for grouping/filtering. */
  category: AuditCategory;
  /** Human-readable summary of what happened. */
  description: string;
  /** Correlation id (e.g. the pending registration / verification request id). */
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
  browser?: string;
  operatingSystem?: string;
  device?: string;
  country?: string;
  /** Snapshot of the affected record BEFORE the change. */
  beforeData?: Record<string, unknown>;
  /** Snapshot of the affected record AFTER the change. */
  afterData?: Record<string, unknown>;
  /** UTC timestamp (default now). */
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    userId: { type: String, index: true },
    performedBy: { type: String, index: true },
    performedByRole: {
      type: String,
      enum: ["admin", "superadmin", "referee", "system"],
      required: true,
    },
    action: { type: String, required: true, index: true },
    category: {
      type: String,
      enum: ["authentication", "verification", "administration", "user_action", "system"],
      required: true,
      index: true,
    },
    description: { type: String, required: true },
    requestId: { type: String, index: true },
    ipAddress: { type: String },
    userAgent: { type: String },
    browser: { type: String },
    operatingSystem: { type: String },
    device: { type: String },
    country: { type: String },
    beforeData: { type: Schema.Types.Mixed },
    afterData: { type: Schema.Types.Mixed },
  },
  { timestamps: true, collection: "audit_logs" },
);

// Efficient filtering + dashboard aggregation indexes.
AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ category: 1, createdAt: -1 });
AuditLogSchema.index({ action: 1, createdAt: -1 });
AuditLogSchema.index({ userId: 1, createdAt: -1 });

let AuditLog: mongoose.Model<IAuditLog>;

try {
  AuditLog =
    (mongoose.models.AuditLog as mongoose.Model<IAuditLog>) ||
    mongoose.model<IAuditLog>("AuditLog");
} catch {
  try {
    AuditLog = model<IAuditLog>("AuditLog", AuditLogSchema);
  } catch {
    // ignore in browser environment
  }
}

export { AuditLog };
