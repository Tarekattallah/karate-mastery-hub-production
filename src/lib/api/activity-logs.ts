import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { ActivityLog } from "@/models/ActivityLog";
import { User } from "@/models/User";
import { getServerSessionCookie } from "@/lib/session-cookie";
import { isAdminRole } from "@/lib/rbac";

async function requireAdmin(): Promise<string> {
  if (typeof window !== "undefined") throw new Error("Unauthorized");

  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");

  const { conn } = await getMongoose();
  const user = await User.findById(token.userId);
  if (!user || !isAdminRole(user.role)) {
    throw new Error("Forbidden: Admin access required");
  }

  return token.userId;
}

export const logActivity = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.action || !data?.details) throw new Error("Action and details are required");
    return input;
  })
  .handler(async ({ data }) => {
    if (typeof window !== "undefined") return;
    const { action, details, metadata } = data as {
      action: string;
      details: string;
      metadata?: Record<string, unknown>;
    };

    const token = await getServerSessionCookie();
    if (!token?.userId) return;

    const { conn } = await getMongoose();
    const user = await User.findById(token.userId);
    if (!user) return;

    const log = new ActivityLog({
      userId: user._id.toString(),
      userFullName: user.fullName || "Unknown",
      userEmail: user.email || "unknown@email.com",
      userRole: user.role || "student",
      action,
      details,
      metadata: metadata || {},
    });

    await log.save();
  });

export const listActivityLogs = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const { conn } = await getMongoose();
  const logs = await ActivityLog.find().sort({ createdAt: -1 }).limit(500);
  return logs.map((l: any) => ({
    id: l._id.toString(),
    userId: l.userId,
    userFullName: l.userFullName,
    userEmail: l.userEmail,
    userRole: l.userRole,
    action: l.action,
    details: l.details,
    metadata: l.metadata,
    created_at: l.createdAt.toISOString(),
  }));
});

// Audit logs for verification admin actions (verification_*) are read-only and
// can NEVER be deleted. Only non-audit general logs may be removed.
const READ_ONLY_AUDIT_PREFIX = "verification_";

function isReadOnlyAuditLog(log: { action?: string }): boolean {
  return typeof log.action === "string" && log.action.startsWith(READ_ONLY_AUDIT_PREFIX);
}

export const deleteActivityLog = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.id) throw new Error("Log ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    await requireAdmin();
    const { id } = data as { id: string };
    const { conn } = await getMongoose();

    const log = await ActivityLog.findById(id);
    if (!log) throw new Error("Log not found");
    if (isReadOnlyAuditLog(log)) {
      throw new Error("Audit logs for verification actions are read-only and cannot be deleted.");
    }

    await ActivityLog.findByIdAndDelete(id);
    return { success: true };
  });

export const clearAllActivityLogs = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  const { conn } = await getMongoose();
  // Never delete verification audit logs. Only clear general non-audit logs.
  const result = await ActivityLog.deleteMany({ action: { $not: /^verification_/ } });
  return { success: true, deletedCount: result.deletedCount };
});
