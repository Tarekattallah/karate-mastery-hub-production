// Admin User Management API (Phase 4).
//
// This is the enterprise admin API for the User Management system. It reuses
// the existing `User`, `VerificationRequest`, RBAC, Admin and AI data instead
// of duplicating them. It exposes:
//   - listUsers        — full referee list with all requested columns + AI data
//   - getUserDetail    — complete profile + verification + AI report + timeline
//   - setUserStatus    — approve/reject/request re-upload/suspend/activate/delete
//   - getDashboardStats— extended admin dashboard statistics (aggregations)
//
// Actions are RBAC-protected (admin) and every important event is recorded to
// the append-only AuditLog via the centralized AuditLogService.

import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { User } from "@/models/User";
import { VerificationRequest } from "@/models/VerificationRequest";
import { getServerSessionCookie } from "@/lib/session-cookie";
import { isAdminRole, isSuperAdminRole } from "@/lib/rbac";
import { emitAuditLog, getUserTimeline } from "@/lib/audit-log-service";

async function requireAdmin(): Promise<{ userId: string; role: string }> {
  if (typeof window !== "undefined") throw new Error("Unauthorized");
  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");
  const { conn } = await getMongoose();
  const user = await User.findById(token.userId);
  if (!user || !isAdminRole(user.role)) {
    throw new Error("Forbidden: Admin access required");
  }
  return { userId: token.userId, role: user.role };
}

async function requireSuperAdmin(): Promise<{ userId: string; role: string }> {
  if (typeof window !== "undefined") throw new Error("Unauthorized");
  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");
  const { conn } = await getMongoose();
  const user = await User.findById(token.userId);
  if (!user || !isSuperAdminRole(user.role)) {
    throw new Error("Forbidden: SuperAdmin access required");
  }
  return { userId: token.userId, role: user.role };
}

type ListUsersFilter = {
  search?: string;
  status?: string;
  role?: string;
  governorate?: string;
  refereeGrade?: string;
  cardSeason?: string;
  region?: string;
  page?: number;
  limit?: number;
};

export const listUsers = createServerFn({ method: "GET" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    await requireAdmin();
    const { conn } = await getMongoose();
    const {
      search,
      status,
      role,
      governorate,
      refereeGrade,
      cardSeason,
      region,
      page = 1,
      limit = 20,
    } = (data || {}) as ListUsersFilter;

    const query: Record<string, unknown> = {};
    if (status && status !== "all") query.accountStatus = status;
    if (role && role !== "all") query.role = role;
    if (governorate) query.governorate = governorate;
    if (refereeGrade) query.refereeGrade = refereeGrade;
    if (cardSeason) query.cardSeason = cardSeason;
    if (region) query.region = region;
    if (search) {
      const regex = new RegExp(search, "i");
      query.$or = [
        { fullName: regex },
        { email: regex },
        { fileNumber: regex },
        { governorate: regex },
      ];
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [users, total] = await Promise.all([
      User.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .select(
          "_id fullName email role provider emailVerified accountStatus accountActive governorate refereeGrade fileNumber birthDate belt region cardSeason renewalDate rejectionReason lastActive createdAt",
        ),
      User.countDocuments(query),
    ]);

    // Fetch the latest verification request per user for AI data columns.
    const userIds = users.map((u: { _id: { toString(): string } }) => u._id.toString());
const requests = await VerificationRequest.find({ userId: { $in: userIds } })
      .sort({ createdAt: -1 })
      .select(
        "userId status aiScore matchPercentage ocrAccuracy imageQuality forgeryRisk aiNotes adminNotes adminDecision updatedAt",
      );
    const requestByUser = new Map<string, Record<string, unknown>>();
    for (const r of requests) {
      const key = r.userId.toString();
      if (!requestByUser.has(key)) {
        requestByUser.set(key, {
          status: r.status,
          aiScore: r.aiScore,
          matchPercentage: r.matchPercentage,
          ocrAccuracy: r.ocrAccuracy,
          imageQuality: r.imageQuality,
          forgeryRisk: r.forgeryRisk,
          aiNotes: r.aiNotes,
          adminNotes: r.adminNotes,
          adminDecision: r.adminDecision,
          updatedAt: r.updatedAt ? new Date(r.updatedAt as Date).toISOString() : undefined,
        });
      }
    }

    type UserRowDoc = {
      _id: { toString(): string };
      fullName?: string;
      email?: string;
      role?: string;
      provider?: string;
      emailVerified?: boolean;
      accountStatus?: string;
      accountActive?: boolean;
      governorate?: string;
      refereeGrade?: string;
      fileNumber?: string;
      birthDate?: unknown;
      belt?: string;
      region?: string;
      cardSeason?: string;
      renewalDate?: unknown;
      rejectionReason?: string;
      lastActive?: unknown;
      createdAt?: unknown;
    };

    const formatted = users.map((u: UserRowDoc) => {
      const vr = requestByUser.get(u._id.toString()) || {};
      const fullName = (u.fullName || "") as string;
      return {
        id: u._id.toString(),
        fullName,
        email: u.email,
        role: u.role,
        provider: u.provider,
        emailVerified: u.emailVerified,
        accountStatus: u.accountStatus,
        accountActive: u.accountActive,
        governorate: u.governorate,
        refereeGrade: u.refereeGrade,
        fileNumber: u.fileNumber,
        birthDate: u.birthDate
          ? new Date(u.birthDate as Date).toISOString().split("T")[0]
          : undefined,
        belt: u.belt,
        region: u.region,
        cardSeason: u.cardSeason,
        renewalDate: u.renewalDate
          ? new Date(u.renewalDate as Date).toISOString().split("T")[0]
          : undefined,
        rejectionReason: u.rejectionReason,
        lastActive: u.lastActive ? new Date(u.lastActive as Date).toISOString() : undefined,
        createdAt: new Date(u.createdAt as Date).toISOString(),
        verification: {
          status: vr.status,
          aiScore: vr.aiScore,
          matchPercentage: vr.matchPercentage,
          ocrAccuracy: vr.ocrAccuracy,
          imageQuality: vr.imageQuality,
          forgeryRisk: vr.forgeryRisk,
          aiNotes: vr.aiNotes,
          adminNotes: vr.adminNotes,
          adminDecision: vr.adminDecision,
          updatedAt: vr.updatedAt,
        },
      };
    });

    return {
      users: formatted,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    };
  });

export const getUserDetail = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const data = input as { id?: string };
    if (!data?.id || typeof data.id !== "string") throw new Error("User ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    await requireAdmin();
    const { id } = data as { id: string };
    const { conn } = await getMongoose();

    const user = await User.findById(id);
    if (!user) throw new Error("User not found");

    const request = await VerificationRequest.findOne({ userId: id }).sort({ createdAt: -1 });

    const timeline = await getUserTimeline(id, 200);

    return {
      user: {
        id: user._id.toString(),
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        provider: user.provider,
        googleId: user.googleId,
        emailVerified: user.emailVerified,
        sessionVersion: user.sessionVersion,
        accountActive: user.accountActive,
        accountStatus: user.accountStatus,
        fileNumber: user.fileNumber,
        birthDate: user.birthDate ? user.birthDate.toISOString().split("T")[0] : undefined,
        belt: user.belt,
        region: user.region,
        cardSeason: user.cardSeason,
        renewalDate: user.renewalDate ? user.renewalDate.toISOString().split("T")[0] : undefined,
        governorate: user.governorate,
        refereeGrade: user.refereeGrade,
        rejectionReason: user.rejectionReason,
        lastActive: user.lastActive ? user.lastActive.toISOString() : undefined,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      },
      verification: request
        ? {
            id: request._id.toString(),
            status: request.status,
            fullName: request.fullName,
            fileNumber: request.fileNumber,
            birthDate: request.birthDate
              ? request.birthDate.toISOString().split("T")[0]
              : undefined,
            belt: request.belt,
            refereeGrade: request.refereeGrade,
            region: request.region,
            cardSeason: request.cardSeason,
            renewalDate: request.renewalDate
              ? request.renewalDate.toISOString().split("T")[0]
              : undefined,
            frontCardImage: request.frontCardImage,
            backCardImage: request.backCardImage,
            selfieImage: request.selfieImage,
            aiScore: request.aiScore,
            aiNotes: request.aiNotes,
            ocrAccuracy: request.ocrAccuracy,
            matchPercentage: request.matchPercentage,
            imageQuality: request.imageQuality,
            forgeryRisk: request.forgeryRisk,
            aiReport: request.aiReport,
            processedImage: request.processedImage,
            ocrResult: request.ocrResult,
            selfieCheck: request.selfieCheck,
            tamperingDetected: request.tamperingDetected,
            adminDecision: request.adminDecision,
            adminNotes: request.adminNotes,
            rejectionReason: request.rejectionReason,
            statusHistory: (request.statusHistory || []).map((s) => ({
              status: s.status,
              changedAt: new Date(s.changedAt).toISOString(),
              changedBy: s.changedBy,
              notes: s.notes,
            })),
            createdAt: request.createdAt.toISOString(),
            updatedAt: request.updatedAt.toISOString(),
          }
        : null,
      timeline,
    };
  });

type SetUserStatusInput = {
  id: string;
  action: string;
  reason?: string;
  notes?: string;
};

export const setUserStatus = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as SetUserStatusInput;
    if (!data?.id || typeof data.id !== "string") throw new Error("User ID is required");
    if (!data?.action || typeof data.action !== "string") throw new Error("Action is required");
    return input;
  })
  .handler(async ({ data }) => {
    const actor = await requireAdmin();
    const { id, action, reason, notes } = data as SetUserStatusInput;
    const { conn } = await getMongoose();

    const user = await User.findById(id);
    if (!user) throw new Error("User not found");

    const before: Record<string, unknown> = {
      accountStatus: user.accountStatus,
      accountActive: user.accountActive,
      role: user.role,
    };

    switch (action) {
      case "approve":
        user.accountStatus = "Approved";
        user.accountActive = true;
        await user.save();
        await emitAuditLog({
          userId: user._id.toString(),
          performedBy: actor.userId,
          performedByRole: actor.role as "admin" | "superadmin",
          action: "admin_approved",
          category: "administration",
          description: `Admin approved user ${user.fullName} (${user.email})`,
          beforeData: before,
          afterData: { accountStatus: user.accountStatus, accountActive: user.accountActive },
        });
        break;
      case "reject":
        user.accountStatus = "Rejected";
        user.accountActive = false;
        user.rejectionReason = reason || notes || "Rejected by admin";
        await user.save();
        await emitAuditLog({
          userId: user._id.toString(),
          performedBy: actor.userId,
          performedByRole: actor.role as "admin" | "superadmin",
          action: "admin_rejected",
          category: "administration",
          description: `Admin rejected user ${user.fullName} (${user.email})`,
          beforeData: before,
          afterData: {
            accountStatus: user.accountStatus,
            accountActive: user.accountActive,
            rejectionReason: user.rejectionReason,
          },
        });
        break;
      case "request_more":
        user.accountStatus = "NeedMoreDocuments";
        user.accountActive = false;
        user.rejectionReason = notes || reason || "Additional documents required";
        await user.save();
        await emitAuditLog({
          userId: user._id.toString(),
          performedBy: actor.userId,
          performedByRole: actor.role as "admin" | "superadmin",
          action: "admin_requested_documents",
          category: "administration",
          description: `Admin requested more documents from ${user.fullName} (${user.email})`,
          beforeData: before,
          afterData: { accountStatus: user.accountStatus, accountActive: user.accountActive },
        });
        break;
      case "suspend":
        user.accountStatus = "Suspended";
        user.accountActive = false;
        user.sessionVersion = (user.sessionVersion ?? 0) + 1;
        user.rejectionReason = notes || reason || "Account suspended";
        await user.save();
        await emitAuditLog({
          userId: user._id.toString(),
          performedBy: actor.userId,
          performedByRole: actor.role as "admin" | "superadmin",
          action: "admin_suspended",
          category: "administration",
          description: `Admin suspended user ${user.fullName} (${user.email})`,
          beforeData: before,
          afterData: { accountStatus: user.accountStatus, accountActive: user.accountActive },
        });
        break;
      case "activate":
        user.accountStatus = "Approved";
        user.accountActive = true;
        if (user.role !== "referee") user.role = "referee";
        await user.save();
        await emitAuditLog({
          userId: user._id.toString(),
          performedBy: actor.userId,
          performedByRole: actor.role as "admin" | "superadmin",
          action: "admin_activated",
          category: "administration",
          description: `Admin activated user ${user.fullName} (${user.email})`,
          beforeData: before,
          afterData: { accountStatus: user.accountStatus, accountActive: user.accountActive },
        });
        break;
      case "delete": {
        // Delete the user's verification requests too.
        await VerificationRequest.deleteMany({ userId: id });
        await emitAuditLog({
          userId: user._id.toString(),
          performedBy: actor.userId,
          performedByRole: actor.role as "admin" | "superadmin",
          action: "admin_deleted_user",
          category: "administration",
          description: `Admin deleted user ${user.fullName} (${user.email})`,
          beforeData: before,
        });
        await User.findByIdAndDelete(id);
        break;
      }
      default:
        throw new Error(`Unknown action: ${action}`);
    }

    return { success: true };
  });

export const getDashboardStats = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const { conn } = await getMongoose();
  const { AuditLog } = await import("@/models/AuditLog");

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [
    totalUsers,
    approved,
    pendingReview,
    rejected,
    suspended,
    needMore,
    aiProcessing,
    admins,
    totalVerificationRequests,
    todayRegistrations,
    todayLogins,
    todayAiVerifications,
    failedLoginAttempts,
    otpRequests,
    otpFailures,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ accountStatus: "Approved" }),
    User.countDocuments({ accountStatus: "PendingAdminReview" }),
    User.countDocuments({ accountStatus: "Rejected" }),
    User.countDocuments({ accountStatus: "Suspended" }),
    User.countDocuments({ accountStatus: "NeedMoreDocuments" }),
    User.countDocuments({ accountStatus: "AIProcessing" }),
    User.countDocuments({ role: { $in: ["admin", "superadmin"] } }),
    VerificationRequest.countDocuments({}),
    AuditLog.countDocuments({
      action: "registration_started",
      createdAt: { $gte: startOfToday },
    }),
    AuditLog.countDocuments({ action: "login_success", createdAt: { $gte: startOfToday } }),
    AuditLog.countDocuments({
      action: "ai_verification_finished",
      createdAt: { $gte: startOfToday },
    }),
    AuditLog.countDocuments({ action: "login_failed" }),
    AuditLog.countDocuments({ action: "otp_sent" }),
    AuditLog.countDocuments({ action: "otp_failed" }),
  ]);

  // Average AI confidence across verification requests that have an AI score.
  const avgAgg = await VerificationRequest.aggregate<{ avg: number | null }>([
    { $match: { aiScore: { $type: "number" } } },
    { $group: { _id: null, avg: { $avg: "$aiScore" } } },
  ]);
  const avgAiConfidence = avgAgg.length > 0 ? Math.round(avgAgg[0].avg ?? 0) : 0;

  return {
    totalUsers,
    approved,
    pendingReview,
    rejected,
    suspended,
    needMore,
    aiProcessing,
    admins,
    totalVerificationRequests,
    todayRegistrations,
    todayLogins,
    todayAiVerifications,
    avgAiConfidence,
    failedLoginAttempts,
    otpRequests,
    otpFailures,
  };
});

// SuperAdmin-only audit log export. Enforced on the backend: only a user with
// the `superadmin` role may call this. Regular admins are rejected.
export const exportAuditLogs = createServerFn({ method: "GET" }).handler(async () => {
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
