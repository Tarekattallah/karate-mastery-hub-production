// Centralized AuditLogService.
//
// This is the SINGLE service responsible for creating and reading audit log
// records. No other module should write directly to the AuditLog collection.
//
// Audit logs are append-only: this service exposes create + read operrations
// ONLY. There is intentionally NO update/delete/clear API so records remain an
// immutable source of truth. Exports are restricted to superadmin on the
// backend (see users.ts).

import { getMongoose } from "@/lib/mongodb";
import { AuditLog, type AuditCategory, type AuditActorRole } from "@/models/AuditLog";
import { getServerSessionCookie } from "@/lib/session-cookie";
import { User } from "@/models/User";

type EmitAuditLogInput = {
  /** The user the action relates to (target user). */
  userId?: string;
  /** The actor who performed the action. Auto-resolved from session when omitted. */
  performedBy?: string;
  performedByRole?: AuditActorRole;
  action: string;
  category: AuditCategory;
  description: string;
  requestId?: string;
  beforeData?: Record<string, unknown>;
  afterData?: Record<string, unknown>;
};

export type AuditLogFilter = {
  userId?: string;
  performedBy?: string;
  action?: string;
  category?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
};

/**
 * JSON-safe value type guaranteed to satisfy TanStack Start's server-function
 * serialization validator. Audit log `beforeData`/`afterData` snapshots are
 * arbitrary data, so this recursive union is used instead of a bare
 * `Record<string, unknown>` (which the validator rejects).
 */
export type AuditJsonValue =
  string | number | boolean | null | AuditJsonValue[] | { [key: string]: AuditJsonValue };

/** Serializable DTO for a single audit log record (safe to cross the wire). */
export type AuditLogEntry = {
  id: string;
  userId?: string;
  performedBy?: string;
  performedByRole: AuditActorRole;
  action: string;
  category: AuditCategory;
  description: string;
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
  browser?: string;
  operatingSystem?: string;
  device?: string;
  country?: string;
  beforeData?: AuditJsonValue;
  afterData?: AuditJsonValue;
  createdAt: string;
};

function parseUserAgent(ua?: string): {
  browser?: string;
  operatingSystem?: string;
  device?: string;
} {
  if (!ua) return {};
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : undefined;
  const operatingSystem = /Windows/.test(ua)
    ? "Windows"
    : /Mac OS X/.test(ua)
      ? "macOS"
      : /Android/.test(ua)
        ? "Android"
        : /iPhone|iPad/.test(ua)
          ? "iOS"
          : /Linux/.test(ua)
            ? "Linux"
            : undefined;
  const device = /iPhone/.test(ua)
    ? "Mobile"
    : /iPad/.test(ua)
      ? "Tablet"
      : /Android/.test(ua)
        ? "Mobile"
        : /Windows|Mac OS X|Linux/.test(ua)
          ? "Desktop"
          : undefined;
  return { browser, operatingSystem, device };
}

function getRequestMeta(): {
  ipAddress: string;
  userAgent: string;
  browser?: string;
  operatingSystem?: string;
  device?: string;
  country?: string;
} {
  let ipAddress = "N/A";
  let userAgent = "N/A";
  let country: string | undefined;
  try {
    // Dynamic import keeps this server-only (throws on client).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getRequest } = require("@tanstack/react-start/server") as {
      getRequest: () => Request | undefined;
    };
    const request = getRequest();
    if (request) {
      ipAddress =
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        request.headers.get("x-real-ip") ||
        "N/A";
      userAgent = request.headers.get("user-agent") || "N/A";
      country =
        request.headers.get("cf-ipcountry") ||
        request.headers.get("x-vercel-ip-country") ||
        undefined;
    }
  } catch {
    // no request context available (e.g. background task)
  }
  const parsed = parseUserAgent(userAgent);
  return { ipAddress, userAgent, country, ...parsed };
}

/**
 * Create an audit log record. Append-only and best-effort: if persistence
 * fails (e.g. DB unavailable) the error is logged but never thrown so audit
 * capture never breaks the primary operation.
 */
export async function emitAuditLog(input: EmitAuditLogInput): Promise<void> {
  try {
    if (typeof window !== "undefined") return;

    const meta = getRequestMeta();
    let performedBy = input.performedBy;
    let performedByRole: AuditActorRole = input.performedByRole ?? "system";

    if (!performedBy && performedByRole !== "system") {
      try {
        const token = await getServerSessionCookie();
        if (token?.userId) {
          performedBy = token.userId;
          const { conn } = await getMongoose();
          const actor = await User.findById(token.userId).select("role");
          if (actor?.role) performedByRole = actor.role as AuditActorRole;
        }
      } catch {
        // session unavailable — leave as system
      }
    }

    const log = new AuditLog({
      userId: input.userId || undefined,
      performedBy: performedBy || undefined,
      performedByRole,
      action: input.action,
      category: input.category,
      description: input.description,
      requestId: input.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      browser: meta.browser,
      operatingSystem: meta.operatingSystem,
      device: meta.device,
      country: meta.country,
      beforeData: input.beforeData,
      afterData: input.afterData,
    });
    await log.save();
  } catch (err) {
    console.error("[audit-log] Failed to record audit log:", err);
  }
}

interface AuditLogDocumentLike {
  _id: { toString(): string };
  userId?: string;
  performedBy?: string;
  performedByRole: AuditActorRole;
  action: string;
  category: AuditCategory;
  description: string;
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
  browser?: string;
  operatingSystem?: string;
  device?: string;
  country?: string;
  beforeData?: Record<string, unknown>;
  afterData?: Record<string, unknown>;
  createdAt?: Date;
}

function toPlainLog(log: AuditLogDocumentLike): AuditLogEntry {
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
    beforeData: log.beforeData as AuditJsonValue | undefined,
    afterData: log.afterData as AuditJsonValue | undefined,
    createdAt: log.createdAt ? new Date(log.createdAt).toISOString() : new Date().toISOString(),
  };
}

/**
 * Query audit logs with filters + search + pagination. Returns plain DTOs.
 */
export async function listAuditLogs(filter: AuditLogFilter = {}) {
  await getMongoose();
  const { userId, performedBy, action, category, search, from, to, page = 1, limit = 50 } = filter;

  const query: Record<string, unknown> = {};
  if (userId) query.userId = userId;
  if (performedBy) query.performedBy = performedBy;
  if (action && action !== "all") query.action = action;
  if (category && category !== "all") query.category = category;

  if (from || to) {
    const range: Record<string, Date> = {};
    if (from) range.$gte = new Date(from);
    if (to) range.$lte = new Date(to);
    query.createdAt = range;
  }

  if (search) {
    const regex = new RegExp(search, "i");
    query.$or = [{ description: regex }, { action: regex }, { category: regex }, { userId: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 50));
  const skip = (pageNum - 1) * limitNum;

  const [logs, total] = await Promise.all([
    AuditLog.find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
    AuditLog.countDocuments(query),
  ]);

  return {
    logs: logs.map(toPlainLog),
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum),
  };
}

/**
 * Audit log source of truth for a single user's activity timeline.
 */
export async function getUserTimeline(userId: string, limit = 100) {
  await getMongoose();
  const logs = await AuditLog.find({ userId }).sort({ createdAt: -1 }).limit(Math.min(500, limit));
  return logs.map(toPlainLog);
}
