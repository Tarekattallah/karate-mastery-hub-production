// Audit Logs admin API (Phase 4).
//
// Exposes the append-only AuditLog collection to admins for the /admin/audit-logs
// page. Listing is admin-protected; export is SuperAdmin-only (enforced here on
// the backend).

import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { User } from "@/models/User";
import { getServerSessionCookie } from "@/lib/session-cookie";
import { isAdminRole, isSuperAdminRole } from "@/lib/rbac";
import { listAuditLogs, getUserTimeline, type AuditJsonValue } from "@/lib/audit-log-service";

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

async function requireSuperAdmin(): Promise<string> {
  if (typeof window !== "undefined") throw new Error("Unauthorized");
  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");
  const { conn } = await getMongoose();
  const user = await User.findById(token.userId);
  if (!user || !isSuperAdminRole(user.role)) {
    throw new Error("Forbidden: SuperAdmin access required");
  }
  return token.userId;
}

export const listAdminAuditLogs = createServerFn({ method: "GET" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    await requireAdmin();
    const filter = (data || {}) as Record<string, unknown>;
    return listAuditLogs({
      userId: typeof filter.userId === "string" ? filter.userId : undefined,
      performedBy: typeof filter.performedBy === "string" ? filter.performedBy : undefined,
      action: typeof filter.action === "string" ? filter.action : undefined,
      category: typeof filter.category === "string" ? filter.category : undefined,
      search: typeof filter.search === "string" ? filter.search : undefined,
      from: typeof filter.from === "string" ? filter.from : undefined,
      to: typeof filter.to === "string" ? filter.to : undefined,
      page: typeof filter.page === "number" ? filter.page : undefined,
      limit: typeof filter.limit === "number" ? filter.limit : undefined,
    });
  });

export const getAuditLogById = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const data = input as { id?: string };
    if (!data?.id || typeof data.id !== "string") throw new Error("Log ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    await requireAdmin();
    const { id } = data as { id: string };
    const { AuditLog } = await import("@/models/AuditLog");
    const log = await AuditLog.findById(id);
    if (!log) throw new Error("Audit log not found");
    return {
      id: log._id.toString(),
      userId: log.userId || undefined,
      performedBy: log.performedBy || undefined,
      performedByRole: log.performedByRole,
      action: log.action,
      category: log.category,
      description: log.description,
      requestId: log.requestId || undefined,
      ipAddress: log.ipAddress || undefined,
      userAgent: log.userAgent || undefined,
      browser: log.browser || undefined,
      operatingSystem: log.operatingSystem || undefined,
      device: log.device || undefined,
      country: log.country || undefined,
      beforeData: (log.beforeData || undefined) as AuditJsonValue | undefined,
      afterData: (log.afterData || undefined) as AuditJsonValue | undefined,
      createdAt: log.createdAt
        ? new Date(log.createdAt as Date).toISOString()
        : new Date().toISOString(),
    };
  });

export const getAuditLogsByUser = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const data = input as { userId?: string };
    if (!data?.userId || typeof data.userId !== "string") throw new Error("User ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    await requireAdmin();
    const { userId } = data as { userId: string };
    return getUserTimeline(userId, 500);
  });

// SuperAdmin-only audit log export. Enforced on the backend.
export const exportAdminAuditLogs = createServerFn({ method: "GET" }).handler(async () => {
  await requireSuperAdmin();
  const { conn } = await getMongoose();
  const { AuditLog } = await import("@/models/AuditLog");
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(10000);

  const headers = [
    "Timestamp",
    "Category",
    "Action",
    "Actor",
    "Actor Role",
    "Target User",
    "Description",
    "IP Address",
    "Browser",
    "OS",
    "Device",
    "Country",
  ];
  const csvEscape = (field: unknown) => `"${String(field ?? "").replace(/"/g, '""')}"`;
  const rows = logs.map((l) =>
    [
      l.createdAt ? new Date(l.createdAt as Date).toISOString() : "",
      l.category,
      l.action,
      l.performedBy || "",
      l.performedByRole || "",
      l.userId || "",
      l.description || "",
      l.ipAddress || "",
      l.browser || "",
      l.operatingSystem || "",
      l.device || "",
      l.country || "",
    ]
      .map(csvEscape)
      .join(","),
  );
  return [headers.map(csvEscape).join(","), ...rows].join("\n");
});
