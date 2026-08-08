import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { getMongoose } from "@/lib/mongodb";
import { verifyCardWithAiEngine } from "@/lib/api/ai-engine";
import { User, type IUser } from "@/models/User";
import { VerificationRequest, type IVerificationRequest } from "@/models/VerificationRequest";
import { ActivityLog } from "@/models/ActivityLog";
import { getServerSessionCookie } from "@/lib/session-cookie";
import {
  sendEmail,
  approvalEmailHtml,
  rejectionEmailHtml,
  needMoreDocumentsEmailHtml,
  suspendedEmailHtml,
  reactivatedEmailHtml,
} from "@/lib/email";
import { hashPassword } from "@/lib/auth";
import { isAdminRole } from "@/lib/rbac";
import { emitAuditLog } from "@/lib/audit-log-service";

type AccountStatus = IUser["accountStatus"];
type VerificationStatus = IVerificationRequest["status"];

// ---------------------------------------------------------------------------
// Audit helper: log every admin action with IP + User-Agent.
// These logs are read-only (see activity-logs.ts: verification_* logs are
// protected from deletion).
// ---------------------------------------------------------------------------

async function logAdminAction(params: {
  userId: string;
  adminId: string;
  action: string;
  oldStatus: string;
  newStatus: string;
  notes?: string;
}) {
  const { conn } = await getMongoose();
  const admin = await User.findById(params.adminId);
  const user = await User.findById(params.userId);
  if (!admin || !user) return;

  let ipAddress = "N/A";
  let userAgent = "N/A";
  try {
    const request = getRequest();
    if (request) {
      ipAddress =
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        request.headers.get("x-real-ip") ||
        "N/A";
      userAgent = request.headers.get("user-agent") || "N/A";
    }
  } catch {
    // no request context available
  }

  await ActivityLog.create({
    userId: user._id.toString(),
    userFullName: user.fullName,
    userEmail: user.email,
    userRole: user.role,
    action: params.action,
    details: `Admin ${admin.fullName} (${admin.email}) changed status from ${params.oldStatus} to ${params.newStatus}. Notes: ${params.notes || "None"}`,
    ipAddress,
    userAgent,
    oldStatus: params.oldStatus,
    newStatus: params.newStatus,
    metadata: {
      adminId: admin._id.toString(),
      adminName: admin.fullName,
      adminEmail: admin.email,
      notes: params.notes,
    },
  });
}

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

async function getCurrentRefereeId(): Promise<string | null> {
  if (typeof window !== "undefined") return null;
  const token = await getServerSessionCookie();
  if (!token?.userId) return null;
  const { conn } = await getMongoose();
  const user = await User.findById(token.userId);
  if (!user || user.role !== "referee") return null;
  return token.userId;
}

function publicUser(user: IUser) {
  return {
    userId: user._id.toString(),
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    emailVerified: user.emailVerified,
    accountStatus: user.accountStatus,
  };
}

// ---------------------------------------------------------------------------
// Serialization helpers.
//
// Server functions must return ONLY plain, JSON-serializable DTOs. Mongoose
// documents and subdocuments are class instances (with methods, getters, and
// internal state) that TanStack Start's seroval serializer cannot serialize —
// it throws `SerovalUnsupportedTypeError`. These helpers strip any Mongoose
// wrapper and return plain objects so the data can safely cross the wire.
// ---------------------------------------------------------------------------

function toPlain<T>(value: T | null | undefined): T | undefined {
  if (value == null) return undefined;
  // Mongoose subdocuments expose toObject(); plain objects pass through intact.
  const candidate = value as unknown as { toObject?: () => unknown };
  if (typeof candidate.toObject === "function") {
    return candidate.toObject() as T;
  }
  return value as T;
}

type PlainSelfieCheck = {
  cardDetected: boolean;
  faceDetected: boolean;
  confidence: number;
  notes: string;
};

function toPlainSelfieCheck(value: unknown): PlainSelfieCheck | undefined {
  const plain = toPlain(value) as
    | { cardDetected?: boolean; faceDetected?: boolean; confidence?: number; notes?: string }
    | undefined;
  if (!plain) return undefined;
  return {
    cardDetected: !!plain.cardDetected,
    faceDetected: !!plain.faceDetected,
    confidence: plain.confidence ?? 0,
    notes: plain.notes ?? "",
  };
}

type PlainTamperingDetected = {
  edited: boolean;
  photoshop: boolean;
  missingRegions: boolean;
  suspiciousModifications: boolean;
  notes: string;
};

function toPlainTamperingDetected(value: unknown): PlainTamperingDetected | undefined {
  const plain = toPlain(value) as
    | {
        edited?: boolean;
        photoshop?: boolean;
        missingRegions?: boolean;
        suspiciousModifications?: boolean;
        notes?: string;
      }
    | undefined;
  if (!plain) return undefined;
  return {
    edited: !!plain.edited,
    photoshop: !!plain.photoshop,
    missingRegions: !!plain.missingRegions,
    suspiciousModifications: !!plain.suspiciousModifications,
    notes: plain.notes ?? "",
  };
}

type PlainStatusHistoryEntry = {
  status: string;
  changedAt: string;
  changedBy?: string;
  notes?: string;
};

function toPlainStatusHistory(value: unknown): PlainStatusHistoryEntry[] | undefined {
  const plain = toPlain(value) as
    | Array<{
        status?: string;
        changedAt?: Date | string;
        changedBy?: string;
        notes?: string;
      }>
    | undefined;
  if (!plain || !Array.isArray(plain)) return undefined;
  return plain.map((entry) => ({
    status: entry.status ?? "",
    changedAt: entry.changedAt ? new Date(entry.changedAt).toISOString() : new Date().toISOString(),
    changedBy: entry.changedBy,
    notes: entry.notes,
  }));
}

// ---------------------------------------------------------------------------
// Profile update
// ---------------------------------------------------------------------------

export const updateRefereeProfile = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as Record<string, unknown>;
    if (!data?.email || typeof data.email !== "string") throw new Error("Email is required");
    return input;
  })
  .handler(async ({ data }) => {
    const refereeId = await getCurrentRefereeId();
    if (!refereeId) throw new Error("Unauthorized");
    const { conn } = await getMongoose();
    const {
      fullName,
      email,
      fileNumber,
      birthDate,
      belt,
      refereeGrade,
      region,
      cardSeason,
      renewalDate,
      password,
      confirm,
    } = data as {
      fullName?: string;
      email?: string;
      fileNumber?: string;
      birthDate?: string;
      belt?: string;
      refereeGrade?: string;
      region?: string;
      cardSeason?: string;
      renewalDate?: string;
      password?: string;
      confirm?: string;
    };

    const user = await User.findById(refereeId);
    if (!user) throw new Error("Account not found");

    if (fullName !== undefined) user.fullName = fullName.trim();
    if (email !== undefined) user.email = email.toLowerCase().trim();
    if (fileNumber !== undefined) user.fileNumber = fileNumber || undefined;
    if (birthDate !== undefined) user.birthDate = birthDate ? new Date(birthDate) : undefined;
    if (belt !== undefined) user.belt = belt || undefined;
    if (refereeGrade !== undefined) user.refereeGrade = refereeGrade || undefined;
    if (region !== undefined) user.region = region || undefined;
    if (cardSeason !== undefined) user.cardSeason = cardSeason || undefined;
    if (renewalDate !== undefined)
      user.renewalDate = renewalDate ? new Date(renewalDate) : undefined;

    if (password && confirm) {
      if (password !== confirm) throw new Error("Passwords do not match");
      if (password.length < 8) throw new Error("Password must be at least 8 characters");
      if (!/[A-Z]/.test(password))
        throw new Error("Password must contain at least one uppercase letter");
      if (!/[a-z]/.test(password))
        throw new Error("Password must contain at least one lowercase letter");
      if (!/\d/.test(password)) throw new Error("Password must contain at least one number");
      const passwordHash = await hashPassword(password);
      user.passwordHash = passwordHash;
      user.provider = "email";
    }

    if (user.accountStatus === "Draft" || user.accountStatus === "Rejected") {
      user.accountStatus = "PendingDocuments";
    }

    await user.save();
    return { user: publicUser(user as IUser) };
  });

// ---------------------------------------------------------------------------
// Document upload flow
// ---------------------------------------------------------------------------

/**
 * Marks the user's account as PendingDocuments (entering the document phase).
 * Used when a verified-but-inactive user opens the verification page so their
 * status reflects the current step of the onboarding funnel.
 */
export const markDocumentUploadStarted = createServerFn({ method: "POST" }).handler(async () => {
  const refereeId = await getCurrentRefereeId();
  if (!refereeId) throw new Error("Unauthorized");
  const { conn } = await getMongoose();
  const user = await User.findById(refereeId);
  if (!user) throw new Error("Account not found");

  if (
    user.accountStatus === "EmailVerified" ||
    user.accountStatus === "PendingDocuments" ||
    user.accountStatus === "NeedMoreDocuments"
  ) {
    user.accountStatus = "PendingDocuments";
    await user.save();
  }

  return { success: true, accountStatus: user.accountStatus };
});

export const submitVerificationRequest = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as Record<string, unknown>;
    if (!data?.frontCardImage || typeof data.frontCardImage !== "string") {
      throw new Error("Front card image is required");
    }
    if (!data?.backCardImage || typeof data.backCardImage !== "string") {
      throw new Error("Back card image is required");
    }
    if (!data?.selfieImage || typeof data.selfieImage !== "string") {
      throw new Error("Selfie image is required");
    }
    return input;
  })
  .handler(async ({ data }) => {
    const refereeId = await getCurrentRefereeId();
    if (!refereeId) throw new Error("Unauthorized");
    const { conn } = await getMongoose();
    const {
      frontCardImage,
      backCardImage,
      selfieImage,
      fullName,
      fileNumber,
      birthDate,
      belt,
      refereeGrade,
      region,
      cardSeason,
      renewalDate,
    } = data as {
      frontCardImage: string;
      backCardImage: string;
      selfieImage: string;
      fullName?: string;
      fileNumber?: string;
      birthDate?: string;
      belt?: string;
      refereeGrade?: string;
      region?: string;
      cardSeason?: string;
      renewalDate?: string;
    };

    const user = await User.findById(refereeId);
    if (!user) throw new Error("Account not found");

    if (fullName) user.fullName = fullName.trim();
    if (fileNumber !== undefined) user.fileNumber = fileNumber || undefined;
    if (birthDate !== undefined) user.birthDate = birthDate ? new Date(birthDate) : undefined;
    if (belt !== undefined) user.belt = belt || undefined;
    if (refereeGrade !== undefined) user.refereeGrade = refereeGrade || undefined;
    if (region !== undefined) user.region = region || undefined;
    if (cardSeason !== undefined) user.cardSeason = cardSeason || undefined;
    if (renewalDate !== undefined)
      user.renewalDate = renewalDate ? new Date(renewalDate) : undefined;

    user.accountStatus = "AIProcessing";
    await user.save();

    const existing = await VerificationRequest.findOne({ userId: refereeId }).sort({
      createdAt: -1,
    });
    if (existing) {
      existing.frontCardImage = frontCardImage;
      existing.backCardImage = backCardImage;
      existing.selfieImage = selfieImage;
      existing.fullName = user.fullName;
      existing.fileNumber = user.fileNumber;
      existing.birthDate = user.birthDate;
      existing.belt = user.belt;
      existing.refereeGrade = user.refereeGrade;
      existing.region = user.region;
      existing.cardSeason = user.cardSeason;
      existing.renewalDate = user.renewalDate;
      // Clear previous AI report so stale results are never shown.
      existing.ocrResult = undefined;
      existing.ocrAccuracy = undefined;
      existing.matchPercentage = undefined;
      existing.imageQuality = undefined;
      existing.forgeryRisk = undefined;
      existing.aiScore = undefined;
      existing.aiNotes = undefined;
      existing.selfieCheck = undefined;
      existing.tamperingDetected = undefined;
      existing.aiReport = undefined;
      existing.processedImage = undefined;
      existing.status = "AIProcessing";
      existing.statusHistory.push({
        status: "AIProcessing",
        changedAt: new Date(),
        changedBy: refereeId,
        notes: "Documents re-uploaded",
      });
      await existing.save();

      await emitAuditLog({
        userId: refereeId,
        performedBy: refereeId,
        performedByRole: "referee",
        action: "documents_uploaded",
        category: "verification",
        description: `Referee ${user.fullName} re-uploaded verification documents`,
        requestId: existing._id.toString(),
        afterData: { fullName: user.fullName, fileNumber: user.fileNumber },
      });

      return { requestId: existing._id.toString() };
    }

    const request = new VerificationRequest({
      userId: refereeId,
      fullName: user.fullName,
      fileNumber: user.fileNumber,
      birthDate: user.birthDate,
      belt: user.belt,
      refereeGrade: user.refereeGrade,
      region: user.region,
      cardSeason: user.cardSeason,
      renewalDate: user.renewalDate,
      frontCardImage,
      backCardImage,
      selfieImage,
      status: "AIProcessing",
      submittedBy: refereeId,
      statusHistory: [
        {
          status: "AIProcessing",
          changedAt: new Date(),
          changedBy: refereeId,
          notes: "Documents submitted",
        },
      ],
    });

    await request.save();

    await emitAuditLog({
      userId: refereeId,
      performedBy: refereeId,
      performedByRole: "referee",
      action: "documents_uploaded",
      category: "verification",
      description: `Referee ${user.fullName} uploaded verification documents`,
      requestId: request._id.toString(),
      afterData: { fullName: user.fullName, fileNumber: user.fileNumber },
    });

    // AI runs in the background; it only reports, it NEVER approves.
    setTimeout(async () => {
      try {
        await applyAiReport(request._id.toString());
      } catch (err) {
        console.error("Background AI verification failed:", err);
      }
    }, 500);

    return { requestId: request._id.toString() };
  });

// ---------------------------------------------------------------------------
// AI verification (routed through the AI Engine REST API)
// AI is an assistant only — it never approves or rejects.
// ---------------------------------------------------------------------------

/**
 * Sends the front-card image + registration data to the AI Engine and stores
 * the structured report on the VerificationRequest. The AI Engine is the single
 * source of truth for image validation, document intelligence (OCR), field
 * extraction, normalization, comparison, confidence and decision.
 *
 * The back card and selfie are NOT sent to the AI Engine yet — they are stored
 * in MongoDB and will be consumed by future phases (face / fraud / tampering
 * detection) without changing this architecture.
 */
async function applyAiReport(requestId: string) {
  const startTotal = Date.now();
  const { conn } = await getMongoose();
  const request = await VerificationRequest.findById(requestId);
  if (!request) return;

  const user = await User.findById(request.userId);
  if (!user) return;

  if (!request.frontCardImage) {
    throw new Error("Front card image is missing — cannot run AI verification");
  }

  // Decode the front card data URL into raw bytes for the AI Engine.
  const base64 = request.frontCardImage.split(",")[1] || request.frontCardImage;
  const imageBytes = Buffer.from(base64, "base64");

  const registrationData: Record<string, string> = {
    fullName: user.fullName || "",
    fileNumber: user.fileNumber || "",
    belt: user.belt || "",
    refereeGrade: user.refereeGrade || "",
    region: user.region || "",
    cardSeason: user.cardSeason || "",
  };
  if (user.birthDate) registrationData.birthDate = user.birthDate.toISOString().split("T")[0];
  if (user.renewalDate) registrationData.renewalDate = user.renewalDate.toISOString().split("T")[0];

  const report = await verifyCardWithAiEngine(imageBytes, registrationData);

  // Persist the AI Engine's structured report verbatim.
  request.aiReport = report;
  request.processedImage = report.documentIntelligence?.croppedImage ?? undefined;

  // Surface the AI Engine's headline scores in the existing scalar fields so
  // the existing admin UI and CSV export keep working without a rewrite.
  request.aiScore = Math.round(report.overallConfidence);
  request.aiNotes = report.errors
    .map((e) => e.message)
    .concat(report.warnings.map((w) => w.message))
    .join("; ");
  request.ocrAccuracy = Math.round(
    report.documentIntelligence?.confidence ?? report.overallConfidence,
  );
  request.imageQuality = report.validationPassed ? 100 : 0;
  request.matchPercentage = Math.round(
    (() => {
      const fields = Object.values(report.fields);
      if (fields.length === 0) return 0;
      const matched = fields.filter((f) => f.matched).length;
      return (matched / fields.length) * 100;
    })(),
  );

  request.status = "PendingAdminReview";
  request.statusHistory.push({
    status: "PendingAdminReview",
    changedAt: new Date(),
    notes:
      `AI verification complete. Decision: ${report.overallDecision}, ` +
      `Confidence: ${report.overallConfidence}%, ` +
      `Validation passed: ${report.validationPassed}, ` +
      `Processing: ${report.processingTimeMs}ms`,
  });

  user.accountStatus = "PendingAdminReview";
  await user.save();
  await request.save();

  await emitAuditLog({
    userId: user._id.toString(),
    performedBy: user._id.toString(),
    performedByRole: "referee",
    action: "ai_verification_finished",
    category: "verification",
    description:
      `AI verification complete for ${user.fullName}. ` +
      `Decision: ${report.overallDecision}, Confidence: ${report.overallConfidence}%, ` +
      `Validation passed: ${report.validationPassed}`,
    requestId: request._id.toString(),
    afterData: {
      decision: report.overallDecision,
      confidence: report.overallConfidence,
      validationPassed: report.validationPassed,
      processingTimeMs: report.processingTimeMs,
    },
  });

  console.log(
    `[AI Engine verification] complete in ${Date.now() - startTotal}ms ` +
      `(AI engine reported ${report.processingTimeMs}ms) — decision=${report.overallDecision}, ` +
      `confidence=${report.overallConfidence}%`,
  );
}

// ---------------------------------------------------------------------------
// Referee-facing: get my verification request
// ---------------------------------------------------------------------------

export const getMyVerificationRequest = createServerFn({ method: "GET" }).handler(async () => {
  const refereeId = await getCurrentRefereeId();
  if (!refereeId) throw new Error("Unauthorized");
  const { conn } = await getMongoose();
  const request = await VerificationRequest.findOne({ userId: refereeId }).sort({ createdAt: -1 });
  if (!request) return null;
  return {
    id: request._id.toString(),
    status: request.status,
    fullName: request.fullName,
    fileNumber: request.fileNumber,
    birthDate: request.birthDate?.toISOString(),
    belt: request.belt,
    refereeGrade: request.refereeGrade,
    region: request.region,
    cardSeason: request.cardSeason,
    renewalDate: request.renewalDate?.toISOString(),
    frontCardImage: request.frontCardImage,
    backCardImage: request.backCardImage,
    selfieImage: request.selfieImage,
    ocrResult: toPlain(request.ocrResult),
    ocrAccuracy: request.ocrAccuracy,
    matchPercentage: request.matchPercentage,
    imageQuality: request.imageQuality,
    forgeryRisk: request.forgeryRisk,
    aiScore: request.aiScore,
    aiNotes: request.aiNotes,
    aiReport: toPlain(request.aiReport),
    processedImage: request.processedImage,
    selfieCheck: toPlainSelfieCheck(request.selfieCheck),
    tamperingDetected: toPlainTamperingDetected(request.tamperingDetected),
    adminDecision: request.adminDecision,
    adminNotes: request.adminNotes,
    rejectionReason: request.rejectionReason,
    statusHistory: toPlainStatusHistory(request.statusHistory),
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
  };
});

// ---------------------------------------------------------------------------
// Admin: list verification requests (RBAC protected)
// ---------------------------------------------------------------------------

export const listVerificationRequests = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const data = input as {
      status?: string;
      search?: string;
      sortBy?: string;
      sortOrder?: string;
      page?: number;
      limit?: number;
      cardSeason?: string;
      region?: string;
      refereeGrade?: string;
    };
    return input;
  })
  .handler(async ({ data }) => {
    await requireAdmin();
    const { conn } = await getMongoose();
    const {
      status,
      search,
      sortBy,
      sortOrder = "desc",
      page = 1,
      limit = 20,
      cardSeason,
      region,
      refereeGrade,
    } = data as {
      status?: string;
      search?: string;
      sortBy?: string;
      sortOrder?: string;
      page?: number;
      limit?: number;
      cardSeason?: string;
      region?: string;
      refereeGrade?: string;
    };

    const query: Record<string, unknown> = {};
    if (status && status !== "all") {
      query.status = status;
    }
    if (cardSeason) query.cardSeason = cardSeason;
    if (region) query.region = region;
    if (refereeGrade) query.refereeGrade = refereeGrade;
    if (search) {
      const regex = new RegExp(search, "i");
      query.$or = [{ fullName: regex }, { fileNumber: regex }, { "user.email": regex }];
    }

    const sort: Record<string, 1 | -1> = {};
    if (sortBy === "date") sort.createdAt = sortOrder === "asc" ? 1 : -1;
    else if (sortBy === "aiScore") sort.aiScore = sortOrder === "asc" ? 1 : -1;
    else if (sortBy === "fileNumber") sort.fileNumber = sortOrder === "asc" ? 1 : -1;
    else if (sortBy === "name") sort.fullName = sortOrder === "asc" ? 1 : -1;
    else sort.createdAt = -1;

    const pageNum = Number(page) || 1;
    const limitNum = Number(limit) || 20;
    const skip = (pageNum - 1) * limitNum;
    const [requests, total] = await Promise.all([
      VerificationRequest.find(query)
        .populate("userId", "email fullName")
        .sort(sort)
        .skip(skip)
        .limit(limitNum),
      VerificationRequest.countDocuments(query),
    ]);

    const formatted = requests.map((r) => ({
      id: r._id.toString(),
      fullName: r.fullName,
      fileNumber: r.fileNumber,
      birthDate: r.birthDate?.toISOString(),
      belt: r.belt,
      refereeGrade: r.refereeGrade,
      region: r.region,
      cardSeason: r.cardSeason,
      renewalDate: r.renewalDate?.toISOString(),
      email: (r.userId as { email?: string })?.email || "",
      status: r.status,
      ocrAccuracy: r.ocrAccuracy,
      matchPercentage: r.matchPercentage,
      imageQuality: r.imageQuality,
      forgeryRisk: r.forgeryRisk,
      aiScore: r.aiScore,
      aiNotes: r.aiNotes,
      aiReport: toPlain(r.aiReport),
      processedImage: r.processedImage,
      selfieCheck: toPlainSelfieCheck(r.selfieCheck),
      tamperingDetected: toPlainTamperingDetected(r.tamperingDetected),
      adminDecision: r.adminDecision,
      adminNotes: r.adminNotes,
      rejectionReason: r.rejectionReason,
      frontCardImage: r.frontCardImage,
      backCardImage: r.backCardImage,
      selfieImage: r.selfieImage,
      ocrResult: r.ocrResult
        ? {
            fileNumber: r.ocrResult.fileNumber,
            fullName: r.ocrResult.fullName,
            birthDate: r.ocrResult.birthDate,
            belt: r.ocrResult.belt,
            cardSeason: r.ocrResult.cardSeason,
            renewalDate: r.ocrResult.renewalDate,
            refereeGrade: r.ocrResult.refereeGrade,
          }
        : undefined,
      statusHistory: r.statusHistory.map((s) => ({
        status: s.status,
        changedAt: s.changedAt ? new Date(s.changedAt).toISOString() : new Date().toISOString(),
        changedBy: s.changedBy,
        notes: s.notes,
      })),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));

    return {
      requests: formatted,
      total,
      page: page as number,
      limit: limit as number,
      totalPages: Math.ceil(total / (limit as number)),
    };
  });

// ---------------------------------------------------------------------------
// Admin actions — each syncs accountActive, records a read-only audit log and
// (where required) sends an email notification.
// ---------------------------------------------------------------------------

export const approveVerification = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as { id: string; notes?: string };
    if (!data?.id || typeof data.id !== "string") throw new Error("Request ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { id, notes } = data as { id: string; notes?: string };
    const { conn } = await getMongoose();

    const request = await VerificationRequest.findById(id);
    if (!request) throw new Error("Verification request not found");

    const user = await User.findById(request.userId);
    if (!user) throw new Error("User not found");
    const oldStatus = request.status;

    request.status = "Approved";
    request.adminDecision = "Approved";
    request.adminNotes = notes || "";
    request.reviewedBy = adminId;
    request.reviewedAt = new Date();
    request.statusHistory.push({
      status: "Approved",
      changedAt: new Date(),
      changedBy: adminId,
      notes: notes || "Approved by admin",
    });
    await request.save();

    user.accountStatus = "Approved";
    user.role = "referee";
    user.accountActive = true;
    await user.save();

    await logAdminAction({
      userId: user._id.toString(),
      adminId,
      action: "verification_approve",
      oldStatus,
      newStatus: "Approved",
      notes,
    });

    await emitAuditLog({
      userId: user._id.toString(),
      performedBy: adminId,
      performedByRole: "admin",
      action: "approved",
      category: "verification",
      description: `Admin approved verification for ${user.fullName}`,
      requestId: request._id.toString(),
      beforeData: { status: oldStatus },
      afterData: { status: "Approved", notes: notes || "" },
    });

    try {
      await sendEmail({
        to: user.email,
        subject: "Your referee account has been approved",
        html: approvalEmailHtml(user.fullName),
        text: `Hello ${user.fullName}, your referee verification has been approved. You can now access the platform.`,
      });
    } catch {
      // email sending failed silently
    }

    return { success: true };
  });

export const rejectVerification = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as { id: string; reason: string };
    if (!data?.id || typeof data.id !== "string") throw new Error("Request ID is required");
    if (!data?.reason || typeof data.reason !== "string")
      throw new Error("Rejection reason is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { id, reason } = data as { id: string; reason: string };
    const { conn } = await getMongoose();

    const request = await VerificationRequest.findById(id);
    if (!request) throw new Error("Verification request not found");

    const user = await User.findById(request.userId);
    if (!user) throw new Error("User not found");
    const oldStatus = request.status;

    request.status = "Rejected";
    request.adminDecision = "Rejected";
    request.adminNotes = reason;
    request.rejectionReason = reason;
    request.reviewedBy = adminId;
    request.reviewedAt = new Date();
    request.statusHistory.push({
      status: "Rejected",
      changedAt: new Date(),
      changedBy: adminId,
      notes: reason,
    });
    await request.save();

    user.accountStatus = "Rejected";
    user.rejectionReason = reason;
    user.accountActive = false;
    await user.save();

    await logAdminAction({
      userId: user._id.toString(),
      adminId,
      action: "verification_reject",
      oldStatus,
      newStatus: "Rejected",
      notes: reason,
    });

    await emitAuditLog({
      userId: user._id.toString(),
      performedBy: adminId,
      performedByRole: "admin",
      action: "rejected",
      category: "verification",
      description: `Admin rejected verification for ${user.fullName}`,
      requestId: request._id.toString(),
      beforeData: { status: oldStatus },
      afterData: { status: "Rejected", reason },
    });

    try {
      await sendEmail({
        to: user.email,
        subject: "Your referee verification was rejected",
        html: rejectionEmailHtml(user.fullName, reason),
        text: `Hello ${user.fullName}, your referee verification was rejected. Reason: ${reason}`,
      });
    } catch {
      // email sending failed silently
    }

    return { success: true };
  });

export const requestMoreDocuments = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as { id: string; notes: string };
    if (!data?.id || typeof data.id !== "string") throw new Error("Request ID is required");
    if (!data?.notes || typeof data.notes !== "string") throw new Error("Notes are required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { id, notes } = data as { id: string; notes: string };
    const { conn } = await getMongoose();

    const request = await VerificationRequest.findById(id);
    if (!request) throw new Error("Verification request not found");

    const user = await User.findById(request.userId);
    if (!user) throw new Error("User not found");
    const oldStatus = request.status;

    request.status = "NeedMoreDocuments";
    request.adminNotes = notes;
    request.adminDecision = "NeedMoreDocuments";
    request.reviewedBy = adminId;
    request.reviewedAt = new Date();
    request.statusHistory.push({
      status: "NeedMoreDocuments",
      changedAt: new Date(),
      changedBy: adminId,
      notes,
    });
    await request.save();

    user.accountStatus = "NeedMoreDocuments";
    user.accountActive = false;
    await user.save();

    await logAdminAction({
      userId: user._id.toString(),
      adminId,
      action: "verification_request_documents",
      oldStatus,
      newStatus: "NeedMoreDocuments",
      notes,
    });

    await emitAuditLog({
      userId: user._id.toString(),
      performedBy: adminId,
      performedByRole: "admin",
      action: "request_more_documents",
      category: "verification",
      description: `Admin requested more documents from ${user.fullName}`,
      requestId: request._id.toString(),
      beforeData: { status: oldStatus },
      afterData: { status: "NeedMoreDocuments", notes },
    });

    try {
      await sendEmail({
        to: user.email,
        subject: "Additional documents required",
        html: needMoreDocumentsEmailHtml(user.fullName, notes),
        text: `Hello ${user.fullName}, we need additional documents for your verification. Notes: ${notes}`,
      });
    } catch {
      // email sending failed silently
    }

    return { success: true };
  });

export const suspendAccount = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as { id: string; notes?: string };
    if (!data?.id || typeof data.id !== "string") throw new Error("Request ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { id, notes } = data as { id: string; notes?: string };
    const { conn } = await getMongoose();

    const request = await VerificationRequest.findById(id);
    if (!request) throw new Error("Verification request not found");

    const user = await User.findById(request.userId);
    if (!user) throw new Error("User not found");
    const oldStatus = request.status;

    request.status = "Suspended";
    request.adminNotes = notes || "Account suspended";
    request.reviewedBy = adminId;
    request.reviewedAt = new Date();
    request.statusHistory.push({
      status: "Suspended",
      changedAt: new Date(),
      changedBy: adminId,
      notes: notes || "Account suspended",
    });
    await request.save();

    user.accountStatus = "Suspended";
    user.accountActive = false;
    // Invalidate all sessions so the user is forced to sign out immediately.
    user.sessionVersion = (user.sessionVersion ?? 0) + 1;
    await user.save();

    await logAdminAction({
      userId: user._id.toString(),
      adminId,
      action: "verification_suspend",
      oldStatus,
      newStatus: "Suspended",
      notes,
    });

    await emitAuditLog({
      userId: user._id.toString(),
      performedBy: adminId,
      performedByRole: "admin",
      action: "suspended",
      category: "verification",
      description: `Admin suspended account for ${user.fullName}`,
      requestId: request._id.toString(),
      beforeData: { status: oldStatus },
      afterData: { status: "Suspended", notes: notes || "" },
    });

    try {
      await sendEmail({
        to: user.email,
        subject: "Your account has been suspended",
        html: suspendedEmailHtml(user.fullName, notes),
        text: `Hello ${user.fullName}, your account has been suspended. Reason: ${notes || "N/A"}`,
      });
    } catch {
      // email sending failed silently
    }

    return { success: true };
  });

export const reactivateAccount = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as { id: string; notes?: string };
    if (!data?.id || typeof data.id !== "string") throw new Error("Request ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { id, notes } = data as { id: string; notes?: string };
    const { conn } = await getMongoose();

    const request = await VerificationRequest.findById(id);
    if (!request) throw new Error("Verification request not found");

    const user = await User.findById(request.userId);
    if (!user) throw new Error("User not found");
    const oldStatus = request.status;

    request.status = "Approved";
    request.adminDecision = "Approved";
    request.adminNotes = notes || "Account reactivated";
    request.reviewedBy = adminId;
    request.reviewedAt = new Date();
    request.statusHistory.push({
      status: "Approved",
      changedAt: new Date(),
      changedBy: adminId,
      notes: notes || "Account reactivated",
    });
    await request.save();

    user.accountStatus = "Approved";
    user.role = "referee";
    user.accountActive = true;
    await user.save();

    await logAdminAction({
      userId: user._id.toString(),
      adminId,
      action: "verification_reactivate",
      oldStatus,
      newStatus: "Approved",
      notes,
    });

    await emitAuditLog({
      userId: user._id.toString(),
      performedBy: adminId,
      performedByRole: "admin",
      action: "reactivated",
      category: "verification",
      description: `Admin reactivated account for ${user.fullName}`,
      requestId: request._id.toString(),
      beforeData: { status: oldStatus },
      afterData: { status: "Approved", notes: notes || "" },
    });

    try {
      await sendEmail({
        to: user.email,
        subject: "Your account has been reactivated",
        html: reactivatedEmailHtml(user.fullName, notes),
        text: `Hello ${user.fullName}, your account has been reactivated.`,
      });
    } catch {
      // email sending failed silently
    }

    return { success: true };
  });

// ---------------------------------------------------------------------------
// Admin: CSV export (RBAC protected)
// ---------------------------------------------------------------------------

export const exportVerificationCsv = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const { conn } = await getMongoose();
  const requests = await VerificationRequest.find()
    .populate("userId", "email fullName")
    .sort({ createdAt: -1 });

  const headers = [
    "Submission Date",
    "Status",
    "Full Name",
    "File Number",
    "Birth Date",
    "Belt",
    "Referee Grade",
    "Region",
    "Card Season",
    "Renewal Date",
    "Email",
    "OCR Accuracy",
    "Data Match %",
    "Image Quality",
    "Forgery Risk",
    "AI Confidence",
    "Selfie Card Detected",
    "Selfie Face Detected",
    "Tampering Detected",
    "AI Notes",
    "Admin Notes",
    "Admin Decision",
  ];

  const csvEscape = (field: unknown) => `"${String(field ?? "").replace(/"/g, '""')}"`;

  const rows = requests.map((r) => {
    const email = (r.userId as { email?: string } | null)?.email || "";
    return [
      r.createdAt.toISOString(),
      r.status,
      r.fullName,
      r.fileNumber || "",
      r.birthDate ? r.birthDate.toISOString().split("T")[0] : "",
      r.belt || "",
      r.refereeGrade || "",
      r.region || "",
      r.cardSeason || "",
      r.renewalDate ? r.renewalDate.toISOString().split("T")[0] : "",
      email,
      r.ocrAccuracy?.toString() || "",
      r.matchPercentage?.toString() || "",
      r.imageQuality?.toString() || "",
      r.forgeryRisk?.toString() || "",
      r.aiScore?.toString() || "",
      r.selfieCheck ? (r.selfieCheck.cardDetected ? "Yes" : "No") : "",
      r.selfieCheck ? (r.selfieCheck.faceDetected ? "Yes" : "No") : "",
      r.tamperingDetected
        ? r.tamperingDetected.edited || r.tamperingDetected.missingRegions
          ? "Yes"
          : "No"
        : "",
      r.aiNotes || "",
      r.adminNotes || "",
      r.adminDecision || "",
    ]
      .map(csvEscape)
      .join(",");
  });

  const csv = [headers.map(csvEscape).join(","), ...rows].join("\n");
  return csv;
});
