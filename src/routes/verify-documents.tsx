import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useRef, useCallback } from "react";
import { useSession } from "@/lib/use-session";
import { submitVerificationRequest, getMyVerificationRequest } from "@/lib/api/verification";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  Loader2,
  Upload,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Shield,
  Mail,
  RefreshCw,
  Scan,
  FileWarning,
  FileText,
  Eye,
  UserCheck,
  Ban,
} from "lucide-react";

export const Route = createFileRoute("/verify-documents")({
  component: VerifyDocumentsPage,
});

type UploadState = "idle" | "uploading" | "processing" | "completed" | "error";

type VerificationRequestData = {
  id: string;
  status: string;
  fullName?: string;
  fileNumber?: string;
  birthDate?: string;
  belt?: string;
  refereeGrade?: string;
  region?: string;
  cardSeason?: string;
  renewalDate?: string;
  frontCardImage?: string;
  backCardImage?: string;
  selfieImage?: string;
  ocrResult?: Record<string, unknown>;
  matchPercentage?: number;
  imageQuality?: number;
  forgeryRisk?: number;
  aiScore?: number;
  aiNotes?: string;
  ocrAccuracy?: number;
  aiReport?: {
    overallDecision?: string;
    overallConfidence?: number;
    processingTimeMs?: number;
    validationPassed?: boolean;
    processingStage?: string;
    documentIntelligence?: {
      documentDetected?: boolean;
      multipleDocuments?: boolean;
      rotation?: number;
      perspectiveCorrected?: boolean;
      confidence?: number;
      rawOcrText?: string;
      croppedImage?: string | null;
    };
    fields?: Record<
      string,
      { entered?: string; detected?: string; matched?: boolean; confidence?: number }
    >;
    warnings?: Array<{ code?: string; message?: string; field?: string | null }>;
    errors?: Array<{ code?: string; message?: string; field?: string | null }>;
  };
  processedImage?: string;
  selfieCheck?: {
    cardDetected?: boolean;
    faceDetected?: boolean;
    confidence?: number;
    notes?: string;
  };
  tamperingDetected?: { detected?: boolean; confidence?: number; notes?: string };
  adminDecision?: string;
  adminNotes?: string;
  rejectionReason?: string;
  statusHistory?: Array<{ status: string; changedAt: string; changedBy?: string; notes?: string }>;
  createdAt: string;
  updatedAt: string;
};

function VerifyDocumentsPage() {
  const navigate = useNavigate();
  const { session, setSession } = useSession();
  const [loading, setLoading] = useState(false);
  const [loadingRequest, setLoadingRequest] = useState(true);
  const [status, setStatus] = useState<UploadState>("idle");
  const [existingRequest, setExistingRequest] = useState<VerificationRequestData | null>(null);
  const [pooling, setPooling] = useState<ReturnType<typeof setInterval> | null>(null);
  const [form, setForm] = useState<{
    frontCard: File | null;
    backCard: File | null;
    selfie: File | null;
    frontPreview: string;
    backPreview: string;
    selfiePreview: string;
  }>({
    frontCard: null,
    backCard: null,
    selfie: null,
    frontPreview: "",
    backPreview: "",
    selfiePreview: "",
  });
  const frontInputRef = useRef<HTMLInputElement>(null);
  const backInputRef = useRef<HTMLInputElement>(null);
  const selfieInputRef = useRef<HTMLInputElement>(null);
  const isMounted = useRef(true);

  // Load existing request status
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const result = await getMyVerificationRequest();
        if (!cancelled) {
          setExistingRequest(result as unknown as VerificationRequestData);
          if (result) {
            const s = result.status as string;
            if (s === "NeedMoreDocuments" || s === "PendingDocuments" || s === "EmailVerified") {
              setStatus("idle");
            } else if (s === "AIProcessing") {
              setStatus("processing");
            } else if (
              s === "PendingAdminReview" ||
              s === "Approved" ||
              s === "Rejected" ||
              s === "Suspended"
            ) {
              setStatus("completed");
            }
          }
        }
      } catch {
        // No existing request
      } finally {
        if (!cancelled) setLoadingRequest(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  // Poll for AI processing status
  useEffect(() => {
    if (existingRequest?.status === "AIProcessing" && !pooling) {
      const interval = setInterval(async () => {
        try {
          const result = await getMyVerificationRequest();
          if (result && result.status !== "AIProcessing") {
            setExistingRequest(result as unknown as VerificationRequestData);
            setStatus("completed");
            if (pooling) clearInterval(pooling);
            setPooling(null);
          }
        } catch {
          // ignore polling errors
        }
      }, 3000);
      setPooling(interval);
    }
    return () => {
      if (pooling) clearInterval(pooling);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingRequest?.status]);

  // Auth guard
  useEffect(() => {
    if (!session) {
      navigate({ to: "/auth", replace: true });
    }
  }, [session, navigate]);

  const validateFile = (file: File | null) => {
    if (!file) return "File is required";
    const allowed = ["image/jpeg", "image/png", "image/jpg"];
    if (!allowed.includes(file.type)) return "Only JPG/PNG files are allowed";
    if (file.size > 10 * 1024 * 1024) return "File size must be less than 10MB";
    return "";
  };

  const handleFileChange = (
    field: "frontCard" | "backCard" | "selfie",
    file: File | null,
    previewField: "frontPreview" | "backPreview" | "selfiePreview",
  ) => {
    const error = validateFile(file);
    if (error) {
      toast.error(error);
      return;
    }
    setForm((f) => ({
      ...f,
      [field]: file,
      [previewField]: file ? URL.createObjectURL(file) : "",
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const frontError = validateFile(form.frontCard);
    const backError = validateFile(form.backCard);
    const selfieError = validateFile(form.selfie);

    if (frontError || backError || selfieError) {
      toast.error("Please upload all required documents");
      return;
    }

    setLoading(true);
    setStatus("uploading");
    try {
      const frontBase64 = await fileToBase64(form.frontCard!);
      const backBase64 = await fileToBase64(form.backCard!);
      const selfieBase64 = await fileToBase64(form.selfie!);

      await submitVerificationRequest({
        data: {
          frontCardImage: frontBase64,
          backCardImage: backBase64,
          selfieImage: selfieBase64,
        },
      });

      setStatus("processing");
      toast.success("Documents uploaded successfully. AI verification is in progress.");

      // Start pooling
      const interval = setInterval(async () => {
        try {
          const result = await getMyVerificationRequest();
          if (result && result.status !== "AIProcessing") {
            setExistingRequest(result as unknown as VerificationRequestData);
            setStatus("completed");
            clearInterval(interval);
          }
        } catch {
          // ignore
        }
      }, 3000);
      setPooling(interval);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      toast.error(message);
      setStatus("error");
    } finally {
      setLoading(false);
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
    });
  };

  const renderUploadArea = (
    title: string,
    field: "frontCard" | "backCard" | "selfie",
    previewField: "frontPreview" | "backPreview" | "selfiePreview",
    inputRef: React.RefObject<HTMLInputElement | null>,
  ) => (
    <div className="space-y-2">
      <Label>{title}</Label>
      <div
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border p-6 transition hover:border-primary/50"
        onClick={() => inputRef.current?.click()}
      >
        {form[previewField] ? (
          <img
            src={form[previewField]}
            alt={title}
            className="max-h-40 rounded-lg object-contain"
          />
        ) : (
          <>
            <Upload className="h-8 w-8 text-muted-foreground" />
            <p className="mt-2 text-xs text-muted-foreground">
              Click to upload (JPG/PNG, max 10MB)
            </p>
          </>
        )}
      </div>
      <Input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/jpg"
        className="hidden"
        onChange={(e) => handleFileChange(field, e.target.files?.[0] || null, previewField)}
      />
      {form[field] && <p className="text-xs text-muted-foreground">{form[field]!.name}</p>}
    </div>
  );

  // ---------- LOADING ----------
  if (loadingRequest) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center space-y-4 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading verification status...</p>
      </div>
    );
  }

  // ---------- ACCOUNT STATUS = APPROVED ----------
  if (session?.accountStatus === "Approved" || existingRequest?.status === "Approved") {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center space-y-4 text-center">
        <div className="rounded-full bg-emerald-100 p-4 dark:bg-emerald-950/40">
          <UserCheck className="h-10 w-10 text-emerald-600" />
        </div>
        <h2 className="font-display text-2xl font-bold text-primary">Account Verified</h2>
        <p className="text-sm text-muted-foreground">
          Your referee account has been verified and approved. You can now access all platform
          features.
        </p>
        <Button onClick={() => navigate({ to: "/dashboard", replace: true })}>
          Go to Dashboard
        </Button>
      </div>
    );
  }

  // ---------- ACCOUNT STATUS = REJECTED ----------
  if (session?.accountStatus === "Rejected" || existingRequest?.status === "Rejected") {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center space-y-4 text-center">
        <div className="rounded-full bg-red-100 p-4 dark:bg-red-950/40">
          <XCircle className="h-10 w-10 text-red-600" />
        </div>
        <h2 className="font-display text-2xl font-bold text-destructive">Verification Rejected</h2>
        <p className="text-sm text-muted-foreground">
          Your referee verification request was not approved.
        </p>
        {(existingRequest?.rejectionReason || existingRequest?.adminNotes) && (
          <div className="max-w-md rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/20 dark:text-red-200">
            <p className="font-semibold">Reason:</p>
            <p>{existingRequest?.rejectionReason || existingRequest?.adminNotes}</p>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          If you believe this is an error, please contact the platform administration.
        </p>
        <Button variant="outline" onClick={() => navigate({ to: "/", replace: true })}>
          Back to Home
        </Button>
      </div>
    );
  }

  // ---------- ACCOUNT STATUS = SUSPENDED ----------
  if (session?.accountStatus === "Suspended" || existingRequest?.status === "Suspended") {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center space-y-4 text-center">
        <div className="rounded-full bg-orange-100 p-4 dark:bg-orange-950/40">
          <Ban className="h-10 w-10 text-orange-600" />
        </div>
        <h2 className="font-display text-2xl font-bold text-orange-600">Account Suspended</h2>
        <p className="text-sm text-muted-foreground">
          Your account has been suspended. Please contact the platform administration for more
          information.
        </p>
        {existingRequest?.adminNotes && (
          <div className="max-w-md rounded-lg border border-orange-200 bg-orange-50 p-4 text-sm text-orange-800 dark:border-orange-900 dark:bg-orange-950/20 dark:text-orange-200">
            <p className="font-semibold">Notes:</p>
            <p>{existingRequest.adminNotes}</p>
          </div>
        )}
        <Button variant="outline" onClick={() => navigate({ to: "/", replace: true })}>
          Back to Home
        </Button>
      </div>
    );
  }

  // ---------- ACCOUNT STATUS = DRAFT (email not verified) ----------
  if (session?.accountStatus === "Draft" && !session?.emailVerified) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center space-y-4 text-center">
        <div className="rounded-full bg-amber-100 p-4 dark:bg-amber-950/40">
          <Mail className="h-10 w-10 text-amber-600" />
        </div>
        <h2 className="font-display text-2xl font-bold text-primary">Verify Your Email First</h2>
        <p className="text-sm text-muted-foreground">
          Before you can upload documents, you must verify your email address. Please check your
          inbox for the verification code.
        </p>
        <Button
          onClick={() => navigate({ to: "/auth", search: { verify: "otp", email: session.email } })}
        >
          <Mail className="mr-2 h-4 w-4" /> Verify Email
        </Button>
      </div>
    );
  }

  // ---------- STATUS = AI PROCESSING ----------
  if (status === "processing" || existingRequest?.status === "AIProcessing") {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center space-y-4 text-center">
        <div className="relative">
          <Loader2 className="h-14 w-14 animate-spin text-primary" />
          <Scan className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 text-primary" />
        </div>
        <h2 className="font-display text-2xl font-bold text-primary">
          AI Verification in Progress
        </h2>
        <p className="text-sm text-muted-foreground">
          Our AI is analyzing your referee card — detecting the card, running OCR, and checking
          image quality. This usually takes a few seconds.
        </p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          Checking documents...
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate({ to: "/verify-documents", replace: true })}
        >
          <RefreshCw className="mr-2 h-3 w-3" /> Refresh
        </Button>
      </div>
    );
  }

  // ---------- STATUS = PENDING ADMIN REVIEW ----------
  if (
    status === "completed" &&
    (existingRequest?.status === "PendingAdminReview" ||
      existingRequest?.status === "NeedMoreDocuments")
  ) {
    // Show AI results summary
    const aiScore = existingRequest?.aiScore ?? 0;
    const matchPct = existingRequest?.matchPercentage ?? 0;
    const imgQuality = existingRequest?.imageQuality ?? 0;
    const forgeryRisk = existingRequest?.forgeryRisk ?? 0;
    const ocrAcc = existingRequest?.ocrAccuracy ?? 0;
    const selfieCheck = existingRequest?.selfieCheck;
    const tampering = existingRequest?.tamperingDetected;

    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="text-center">
          <div className="mx-auto flex w-fit items-center gap-3 rounded-full bg-blue-100 p-3 dark:bg-blue-950/40">
            <Clock className="h-8 w-8 text-blue-600" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold text-primary">
            {existingRequest?.status === "NeedMoreDocuments"
              ? "Additional Documents Required"
              : "Waiting for Administrator Review"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {existingRequest?.status === "NeedMoreDocuments"
              ? "An administrator has requested updated documents. Please re-upload below."
              : "Your documents have been reviewed by AI. An administrator will review them shortly."}
          </p>
        </div>

        {existingRequest?.adminNotes && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/20 dark:text-amber-200">
            <p className="font-semibold">Admin Notes:</p>
            <p className="mt-1">{existingRequest.adminNotes}</p>
          </div>
        )}

        {/* AI Report Summary */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-primary">
            <Scan className="h-5 w-5 text-[var(--gold)]" />
            AI Verification Report
          </h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <MetricRow
              label="AI Confidence"
              value={`${aiScore}%`}
              color={
                aiScore >= 80
                  ? "text-emerald-600"
                  : aiScore >= 50
                    ? "text-yellow-600"
                    : "text-red-600"
              }
            />
            <MetricRow
              label="OCR Accuracy"
              value={`${ocrAcc}%`}
              color={
                ocrAcc >= 80
                  ? "text-emerald-600"
                  : ocrAcc >= 50
                    ? "text-yellow-600"
                    : "text-red-600"
              }
            />
            <MetricRow
              label="Data Match"
              value={`${matchPct}%`}
              color={
                matchPct >= 80
                  ? "text-emerald-600"
                  : matchPct >= 50
                    ? "text-yellow-600"
                    : "text-red-600"
              }
            />
            <MetricRow
              label="Image Quality"
              value={`${imgQuality}%`}
              color={
                imgQuality >= 80
                  ? "text-emerald-600"
                  : imgQuality >= 50
                    ? "text-yellow-600"
                    : "text-red-600"
              }
            />
            <MetricRow
              label="Forgery Risk"
              value={`${forgeryRisk}%`}
              color={
                forgeryRisk <= 20
                  ? "text-emerald-600"
                  : forgeryRisk <= 50
                    ? "text-yellow-600"
                    : "text-red-600"
              }
            />
            {selfieCheck && (
              <MetricRow
                label="Selfie Match"
                value={selfieCheck.cardDetected && selfieCheck.faceDetected ? "Pass" : "Review"}
                color={
                  selfieCheck.cardDetected && selfieCheck.faceDetected
                    ? "text-emerald-600"
                    : "text-yellow-600"
                }
              />
            )}
            {tampering && (
              <MetricRow
                label="Tampering"
                value={tampering.detected ? "Suspicious" : "Clean"}
                color={tampering.detected ? "text-red-600" : "text-emerald-600"}
              />
            )}
          </div>
          {existingRequest?.aiNotes && (
            <p className="mt-4 text-xs text-muted-foreground border-t border-border pt-3">
              <span className="font-semibold">AI Notes:</span> {existingRequest.aiNotes}
            </p>
          )}
        </div>

        {/* AI Detailed Report — raw OCR text + field comparison + corrected image */}
        {existingRequest?.aiReport &&
          (() => {
            const report = existingRequest.aiReport;
            const di = report.documentIntelligence;
            const errors = report.errors || [];
            const warnings = report.warnings || [];
            const fields = report.fields ? Object.entries(report.fields) : [];
            return (
              <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
                <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-primary">
                  <FileText className="h-5 w-5 text-[var(--gold)]" />
                  AI Analysis Details
                </h3>

                {/* Corrected card image from the AI engine */}
                {existingRequest.processedImage && (
                  <div className="mt-4">
                    <p className="text-xs text-muted-foreground">Corrected Card Image (by AI)</p>
                    <img
                      src={existingRequest.processedImage}
                      alt="Corrected card"
                      className="mt-1 max-h-48 rounded-lg border border-border object-contain"
                    />
                  </div>
                )}

                {/* Raw OCR text */}
                {di?.rawOcrText && (
                  <div className="mt-4">
                    <p className="text-xs text-muted-foreground">Raw OCR Text</p>
                    <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                      {di.rawOcrText}
                    </pre>
                  </div>
                )}

                {/* Field comparison table */}
                {fields.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs text-muted-foreground">Field Comparison</p>
                    <div className="mt-1 overflow-x-auto rounded-lg border border-border">
                      <table className="w-full text-sm">
                        <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2 font-semibold">Field</th>
                            <th className="px-3 py-2 font-semibold">Entered</th>
                            <th className="px-3 py-2 font-semibold">Detected</th>
                            <th className="px-3 py-2 font-semibold">Match</th>
                            <th className="px-3 py-2 font-semibold">Confidence</th>
                          </tr>
                        </thead>
                        <tbody>
                          {fields.map(([key, field]) => (
                            <tr key={key} className="border-t border-border">
                              <td className="px-3 py-2 font-medium">{key}</td>
                              <td className="px-3 py-2">{field.entered || "—"}</td>
                              <td className="px-3 py-2">{field.detected || "—"}</td>
                              <td className="px-3 py-2">
                                {field.matched ? (
                                  <span className="text-emerald-600">✓</span>
                                ) : (
                                  <span className="text-red-500">✗</span>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                {field.confidence !== undefined ? `${field.confidence}%` : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {errors.length > 0 && (
                  <div className="mt-4 space-y-1">
                    <p className="text-xs font-semibold text-red-600">AI Errors</p>
                    {errors.map((e, i) => (
                      <p key={i} className="text-xs text-red-600">
                        • {e.message}
                      </p>
                    ))}
                  </div>
                )}
                {warnings.length > 0 && (
                  <div className="mt-4 space-y-1">
                    <p className="text-xs font-semibold text-amber-600">AI Warnings</p>
                    {warnings.map((w, i) => (
                      <p key={i} className="text-xs text-amber-600">
                        • {w.message}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

        {/* Uploaded documents preview */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-primary">
            <Eye className="h-5 w-5 text-[var(--gold)]" />
            Uploaded Documents
          </h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {existingRequest?.frontCardImage && (
              <div>
                <p className="text-xs text-muted-foreground">Front Card</p>
                <img
                  src={existingRequest.frontCardImage}
                  alt="Front"
                  className="mt-1 max-h-32 rounded-lg border border-border object-contain"
                />
              </div>
            )}
            {existingRequest?.backCardImage && (
              <div>
                <p className="text-xs text-muted-foreground">Back Card</p>
                <img
                  src={existingRequest.backCardImage}
                  alt="Back"
                  className="mt-1 max-h-32 rounded-lg border border-border object-contain"
                />
              </div>
            )}
            {existingRequest?.selfieImage && (
              <div>
                <p className="text-xs text-muted-foreground">Selfie</p>
                <img
                  src={existingRequest.selfieImage}
                  alt="Selfie"
                  className="mt-1 max-h-32 rounded-lg border border-border object-contain"
                />
              </div>
            )}
          </div>
        </div>

        {existingRequest?.status === "NeedMoreDocuments" && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/20 dark:text-amber-200">
            <p className="font-semibold">Please re-upload your documents</p>
            <p className="mt-1">
              An administrator requested clearer or updated images. You can upload new documents
              below.
            </p>
          </div>
        )}
      </div>
    );
  }

  // Show file upload form if status === "completed" && NeedMoreDocuments
  // or if status === "idle" (no existing request, or EmailVerified/PendingDocuments)
  const showUploadForm =
    status === "idle" ||
    existingRequest?.status === "NeedMoreDocuments" ||
    existingRequest?.status === "PendingDocuments" ||
    existingRequest?.status === "EmailVerified";

  if (!showUploadForm) {
    // Fallback: show generic waiting
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center space-y-4 text-center">
        <Clock className="h-12 w-12 text-muted-foreground/50" />
        <h2 className="font-display text-2xl font-bold text-primary">Verification in Progress</h2>
        <p className="text-sm text-muted-foreground">
          Your account is being processed. Please wait for administrator approval.
        </p>
        <Button
          variant="outline"
          onClick={() => navigate({ to: "/verify-documents", replace: true })}
        >
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>
    );
  }

  // ========== UPLOAD FORM ==========
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-primary">Complete Verification</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Upload the required documents to complete your referee verification.
        </p>
      </div>

      {existingRequest?.status === "NeedMoreDocuments" && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/20 dark:text-amber-200">
          <p className="font-semibold">Additional documents required</p>
          <p className="mt-1">
            {existingRequest.adminNotes || "Please re-upload your documents with clearer images."}
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {renderUploadArea("Front of Referee ID Card", "frontCard", "frontPreview", frontInputRef)}
        {renderUploadArea("Back of Referee ID Card", "backCard", "backPreview", backInputRef)}
        {renderUploadArea("Selfie holding Referee Card", "selfie", "selfiePreview", selfieInputRef)}

        <div className="rounded-lg border border-border bg-muted/50 p-4 text-xs text-muted-foreground">
          <p className="font-semibold text-primary">Requirements:</p>
          <ul className="mt-1 list-inside list-disc space-y-1">
            <li>Format: JPG or PNG</li>
            <li>Maximum size: 10 MB per image</li>
            <li>Images must be clear and readable</li>
            <li>Selfie must clearly show the referee card</li>
          </ul>
        </div>

        <Button
          type="submit"
          disabled={loading || !form.frontCard || !form.backCard || !form.selfie}
          className="w-full bg-primary text-primary-foreground"
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Uploading...
            </>
          ) : (
            <>
              <Upload className="mr-2 h-4 w-4" /> Submit Documents
            </>
          )}
        </Button>
      </form>
    </div>
  );
}

function MetricRow({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-sm font-semibold ${color}`}>{value}</span>
    </div>
  );
}
