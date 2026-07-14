import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { ActivityLog } from "@/models/ActivityLog";
import { User } from "@/models/User";
import { getServerSessionCookie } from "@/lib/session-cookie";

async function requireAdmin(): Promise<string> {
  if (typeof window !== "undefined") throw new Error("Unauthorized");

  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");

  const { conn } = await getMongoose();
  const user = await User.findById(token.userId);
  if (!user || user.role !== "admin") {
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

export const listActivityLogs = createServerFn({ method: "GET" })
  .handler(async () => {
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
    await ActivityLog.findByIdAndDelete(id);
    return { success: true };
  });

export const clearAllActivityLogs = createServerFn({ method: "POST" })
  .handler(async () => {
    await requireAdmin();
    const { conn } = await getMongoose();
    await ActivityLog.deleteMany({});
    return { success: true };
  });
