import mongoose, { Schema, model, Document } from "mongoose";

export type VerificationStatus =
  | "PendingDocuments"
  | "AIProcessing"
  | "PendingAdminReview"
  | "Approved"
  | "Rejected"
  | "NeedMoreDocuments"
  | "Suspended";

export interface IOcrResult {
  fileNumber?: string;
  fullName?: string;
  birthDate?: string;
  belt?: string;
  cardSeason?: string;
  renewalDate?: string;
  refereeGrade?: string;
  [key: string]: string | undefined;
}

// Structured report returned by the AI Engine (POST /api/v1/verify-card).
// Mirrors the AI Engine's VerifyCardResponsePayload. The website stores this
// verbatim so the admin UI can render the full AI analysis (validation, OCR,
// extracted fields, comparison, confidence, decision, reasons, processing
// times) without any knowledge of how the engine works internally.
export interface IAiEngineReport {
  overallDecision: "PASS" | "REVIEW" | "FAIL";
  overallConfidence: number;
  processingTimeMs: number;
  validationPassed: boolean;
  processingStage: string;
  imageValidation?: {
    valid: boolean;
    format: string;
    rotation: number;
    blurScore: number;
    brightness: number;
    contrast: number;
    noiseLevel: number;
    imageWidth: number;
    imageHeight: number;
  } | null;
  documentIntelligence?: {
    documentDetected: boolean;
    multipleDocuments: boolean;
    boundingBox?: {
      x: number;
      y: number;
      width: number;
      height: number;
    } | null;
    rotation: number;
    perspectiveCorrected: boolean;
    confidence: number;
    rawOcrText: string;
    croppedImage: string | null;
  } | null;
  fields: Record<
    string,
    {
      entered: string;
      detected: string;
      matched: boolean;
      confidence: number;
    }
  >;
  warnings: Array<{ code: string; message: string; field?: string | null }>;
  errors: Array<{ code: string; message: string; field?: string | null }>;
}

export interface IVerificationRequest extends Document {
  userId: mongoose.Types.ObjectId;
  fullName: string;
  fileNumber?: string;
  birthDate?: Date;
  belt?: string;
  refereeGrade?: string;
  region?: string;
  cardSeason?: string;
  renewalDate?: Date;
  frontCardImage?: string;
  backCardImage?: string;
  selfieImage?: string;
  ocrResult?: IOcrResult;
  ocrAccuracy?: number;
  matchPercentage?: number;
  imageQuality?: number;
  forgeryRisk?: number;
  aiScore?: number;
  aiNotes?: string;
  // Structured report from the AI Engine (POST /api/v1/verify-card). Stored
  // verbatim so the admin UI can render the full AI analysis.
  aiReport?: IAiEngineReport;
  // Corrected (perspective-corrected, cropped, rotated) card image produced by
  // the AI Engine's document-intelligence stage, base64-encoded (JPEG).
  processedImage?: string;
  selfieCheck?: {
    cardDetected: boolean;
    faceDetected: boolean;
    confidence: number;
    notes: string;
  };
  tamperingDetected?: {
    edited: boolean;
    photoshop: boolean;
    missingRegions: boolean;
    suspiciousModifications: boolean;
    notes: string;
  };
  adminDecision?: string;
  adminNotes?: string;
  rejectionReason?: string;
  status: VerificationStatus;
  statusHistory: Array<{
    status: VerificationStatus;
    changedAt: Date;
    changedBy?: string;
    notes?: string;
  }>;
  submittedBy: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const VerificationRequestSchema = new Schema<IVerificationRequest>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    fullName: { type: String, required: true, trim: true },
    fileNumber: { type: String, sparse: true },
    birthDate: { type: Date },
    belt: { type: String },
    refereeGrade: { type: String },
    region: { type: String },
    cardSeason: { type: String },
    renewalDate: { type: Date },
    frontCardImage: { type: String },
    backCardImage: { type: String },
    selfieImage: { type: String },
    ocrResult: { type: Schema.Types.Mixed },
    ocrAccuracy: { type: Number, min: 0, max: 100 },
    matchPercentage: { type: Number, min: 0, max: 100 },
    imageQuality: { type: Number, min: 0, max: 100 },
    forgeryRisk: { type: Number, min: 0, max: 100 },
    aiScore: { type: Number, min: 0, max: 100 },
    aiNotes: { type: String },
    aiReport: { type: Schema.Types.Mixed },
    processedImage: { type: String },
    selfieCheck: {
      cardDetected: { type: Boolean, default: false },
      faceDetected: { type: Boolean, default: false },
      confidence: { type: Number, min: 0, max: 100 },
      notes: { type: String },
    },
    tamperingDetected: {
      edited: { type: Boolean, default: false },
      photoshop: { type: Boolean, default: false },
      missingRegions: { type: Boolean, default: false },
      suspiciousModifications: { type: Boolean, default: false },
      notes: { type: String },
    },
    adminDecision: { type: String },
    adminNotes: { type: String },
    rejectionReason: { type: String },
    status: {
      type: String,
      enum: [
        "PendingDocuments",
        "AIProcessing",
        "PendingAdminReview",
        "Approved",
        "Rejected",
        "NeedMoreDocuments",
        "Suspended",
      ],
      default: "PendingDocuments",
      index: true,
    },
    statusHistory: [
      {
        status: { type: String, required: true },
        changedAt: { type: Date, required: true, default: Date.now },
        changedBy: { type: String },
        notes: { type: String },
      },
    ],
    submittedBy: { type: String, required: true },
    reviewedBy: { type: String },
    reviewedAt: { type: Date },
  },
  { timestamps: true, collection: "verification_requests" },
);

let VerificationRequest: mongoose.Model<IVerificationRequest>;

try {
  VerificationRequest =
    (mongoose.models.VerificationRequest as mongoose.Model<IVerificationRequest>) ||
    mongoose.model<IVerificationRequest>("VerificationRequest");
} catch {
  try {
    VerificationRequest = model<IVerificationRequest>(
      "VerificationRequest",
      VerificationRequestSchema,
    );
  } catch {
    // ignore in browser environment
  }
}

export { VerificationRequest };
