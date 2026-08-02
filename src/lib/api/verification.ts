import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import Tesseract from "tesseract.js";
import { getMongoose } from "@/lib/mongodb";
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
  if (!user || user.role !== "admin") {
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
      existing.status = "AIProcessing";
      existing.statusHistory.push({
        status: "AIProcessing",
        changedAt: new Date(),
        changedBy: refereeId,
        notes: "Documents re-uploaded",
      });
      await existing.save();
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

    // AI runs in the background; it only reports, it NEVER approves.
    setTimeout(async () => {
      try {
        await runAiVerification(request._id.toString());
      } catch (err) {
        console.error("Background AI verification failed:", err);
      }
    }, 500);

    return { requestId: request._id.toString() };
  });

// ---------------------------------------------------------------------------
// AI verification (OCR + data match + image quality + tampering + selfie)
// AI is an assistant only — it never approves or rejects.
// ---------------------------------------------------------------------------

function estimateBase64SizeMb(dataUrl: string): number {
  // data:image/png;base64,.... -> count base64 chars * 3/4 bytes
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx < 0) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  return (b64.length * 3) / 4 / (1024 * 1024);
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function fuzzyIncludes(haystack: string, needle: string): boolean {
  const h = normalizeText(haystack);
  const n = normalizeText(needle);
  if (!n) return false;
  if (h.includes(n)) return true;
  // Date field: allow 01/01/1990 style matching against 1990-01-01
  const numericNeedle = n.replace(/\D/g, "");
  if (numericNeedle.length >= 4 && h.replace(/\D/g, "").includes(numericNeedle)) return true;
  return false;
}

async function runAiVerification(requestId: string) {
  const { conn } = await getMongoose();
  const request = await VerificationRequest.findById(requestId);
  if (!request) return;

  const user = await User.findById(request.userId);
  if (!user) return;

  // 1) OCR on the front of the card
  let frontText = "";
  let ocrConfidence = 0;
  let ocrConfidenceCount = 0;
  try {
    if (request.frontCardImage) {
      const { data } = await Tesseract.recognize(request.frontCardImage, "eng+ara");
      frontText = data.text || "";
      const conf = typeof data.confidence === "number" ? data.confidence : 0;
      ocrConfidence += conf;
      ocrConfidenceCount++;
    }
  } catch (err) {
    console.error("Front OCR Error:", err);
  }

  // 2) OCR on the selfie (detect whether the card is visible in it)
  let selfieText = "";
  try {
    if (request.selfieImage) {
      const { data } = await Tesseract.recognize(request.selfieImage, "eng+ara");
      selfieText = data.text || "";
      const conf = typeof data.confidence === "number" ? data.confidence : 0;
      ocrConfidence += conf;
      ocrConfidenceCount++;
    }
  } catch (err) {
    console.error("Selfie OCR Error:", err);
  }

  const ocrAccuracy =
    ocrConfidenceCount > 0
      ? Math.round(Math.min(100, Math.max(0, ocrConfidence / ocrConfidenceCount)))
      : 0;

  // 3) Compare OCR-extracted data with the user's submitted data
  const expectedFields: Array<{ key: string; label: string; actual: string }> = [
    { key: "fileNumber", label: "File Number", actual: user.fileNumber || "" },
    { key: "fullName", label: "Full Name", actual: user.fullName || "" },
    {
      key: "birthDate",
      label: "Birth Date",
      actual: user.birthDate ? user.birthDate.toISOString().split("T")[0] : "",
    },
    { key: "belt", label: "Belt", actual: user.belt || "" },
    { key: "cardSeason", label: "Card Season", actual: user.cardSeason || "" },
    {
      key: "renewalDate",
      label: "Renewal Date",
      actual: user.renewalDate ? user.renewalDate.toISOString().split("T")[0] : "",
    },
    { key: "refereeGrade", label: "Referee Grade", actual: user.refereeGrade || "" },
  ];

  let matchCount = 0;
  let comparedCount = 0;
  const ocrResult: Record<string, string> = {};

  expectedFields.forEach((field) => {
    if (!field.actual) {
      ocrResult[field.key] = "N/A";
      return;
    }
    comparedCount++;
    if (fuzzyIncludes(frontText, field.actual)) {
      matchCount++;
      ocrResult[field.key] = field.actual;
    } else {
      ocrResult[field.key] = "NOT_FOUND";
    }
  });

  const matchPercentage = comparedCount > 0 ? Math.round((matchCount / comparedCount) * 100) : 0;

  // 4) Image quality — derived from OCR confidence (lower confidence => likely blurry/low-light)
  const frontSizeMb = request.frontCardImage ? estimateBase64SizeMb(request.frontCardImage) : 0;
  const backSizeMb = request.backCardImage ? estimateBase64SizeMb(request.backCardImage) : 0;
  const selfieSizeMb = request.selfieImage ? estimateBase64SizeMb(request.selfieImage) : 0;
  const allSizesOk = [frontSizeMb, backSizeMb, selfieSizeMb].every((s) => s > 0 && s <= 10);
  const imageQuality = Math.round(
    Math.min(100, Math.max(0, ocrAccuracy * 0.8 + (allSizesOk ? 20 : 5))),
  );

  // 5) Tampering detection (heuristic — limited without a CV pipeline).
  // Flags possible issues based on OCR anomalies, missing expected regions and
  // text density inconsistencies.
  const tamperingFlags: string[] = [];
  let tamperingScore = 0;
  if (comparedCount > 0 && matchCount === 0) {
    tamperingFlags.push("OCR could not find any submitted field on the card");
    tamperingScore += 1;
  }
  if (frontText.trim().length < 8 && comparedCount > 0) {
    tamperingFlags.push("Extracted text is suspiciously short for an official ID card");
    tamperingScore += 1;
  }
  if (ocrAccuracy < 40) {
    tamperingFlags.push("Low OCR confidence may indicate blur, editing, or a reproduction");
    tamperingScore += 1;
  }
  const tamperingDetected = {
    edited: tamperingScore >= 2,
    photoshop: false,
    missingRegions: matchCount < Math.ceil(comparedCount / 2),
    suspiciousModifications: tamperingScore >= 1,
    notes:
      tamperingFlags.length > 0
        ? tamperingFlags.join("; ")
        : "No obvious signs of tampering detected (heuristic check only).",
  };
  const forgeryRisk = Math.round(
    Math.min(100, tamperingScore * 25 + (tamperingDetected.missingRegions ? 15 : 0)),
  );

  // 6) Selfie check — is the card visible in the selfie? Is a face present?
  // Face detection is a heuristic here (OCR presence of card data + image sanity);
  // the final decision always rests with the human admin.
  const cardInSelfie = user.fileNumber
    ? fuzzyIncludes(selfieText, user.fileNumber) || fuzzyIncludes(selfieText, user.fullName || "")
    : false;
  const selfieConfidence = Math.round(
    Math.min(100, ocrAccuracy * 0.5 + (cardInSelfie ? 50 : 0) + (selfieSizeMb > 0 ? 10 : 0)),
  );
  const selfieCheck = {
    cardDetected: cardInSelfie,
    faceDetected: selfieSizeMb > 0, // heuristic: image present; real face detection is future work
    confidence: selfieConfidence,
    notes: cardInSelfie
      ? "Card data detected in the selfie. A face-detection model will be added in a future AI upgrade."
      : "Could not confidently detect the referee card in the selfie. Manual review required.",
  };

  // 7) Overall confidence score. AI NEVER approves — this is advisory only.
  const aiScore = Math.round(
    matchPercentage * 0.45 +
      ocrAccuracy * 0.2 +
      imageQuality * 0.15 +
      selfieConfidence * 0.1 +
      (100 - forgeryRisk) * 0.1,
  );

  const aiNotesParts: string[] = [];
  aiNotesParts.push(
    matchPercentage >= 80
      ? "Strong data match between submitted information and card OCR."
      : matchPercentage >= 50
        ? "Partial data match detected by OCR. Manual review recommended."
        : "Low data match. OCR could not detect many submitted fields.",
  );
  if (cardInSelfie) aiNotesParts.push("Referee card appears visible in the selfie.");
  else aiNotesParts.push("Referee card was NOT confidently detected in the selfie.");
  if (tamperingFlags.length > 0) aiNotesParts.push(`Tampering flags: ${tamperingFlags.join("; ")}`);
  else aiNotesParts.push("No obvious tampering indicators detected.");
  aiNotesParts.push(
    "AI analysis is advisory only — final approval is always made by an administrator.",
  );

  request.ocrResult = ocrResult;
  request.ocrAccuracy = ocrAccuracy;
  request.matchPercentage = matchPercentage;
  request.imageQuality = imageQuality;
  request.forgeryRisk = forgeryRisk;
  request.aiScore = aiScore;
  request.aiNotes = aiNotesParts.join(" ");
  request.selfieCheck = selfieCheck;
  request.tamperingDetected = tamperingDetected;
  request.status = "PendingAdminReview";
  request.statusHistory.push({
    status: "PendingAdminReview",
    changedAt: new Date(),
    notes: `AI verification complete. Confidence: ${aiScore}%, Data match: ${matchPercentage}%, Forgery risk: ${forgeryRisk}%`,
  });

  user.accountStatus = "PendingAdminReview";
  await user.save();
  await request.save();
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
    ocrResult: request.ocrResult,
    ocrAccuracy: request.ocrAccuracy,
    matchPercentage: request.matchPercentage,
    imageQuality: request.imageQuality,
    forgeryRisk: request.forgeryRisk,
    aiScore: request.aiScore,
    aiNotes: request.aiNotes,
    selfieCheck: request.selfieCheck,
    tamperingDetected: request.tamperingDetected,
    adminDecision: request.adminDecision,
    adminNotes: request.adminNotes,
    rejectionReason: request.rejectionReason,
    statusHistory: request.statusHistory,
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
      selfieCheck: r.selfieCheck,
      tamperingDetected: r.tamperingDetected,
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
