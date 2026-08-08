import {
  BrainCircuit,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  ShieldAlert,
  UserCheck,
  FileSearch,
} from "lucide-react";

export type AiAnalysisData = {
  status?: string;
  aiScore?: number;
  matchPercentage?: number;
  ocrAccuracy?: number;
  imageQuality?: number;
  forgeryRisk?: number;
  aiNotes?: string;
  frontCardImage?: string;
  backCardImage?: string;
  selfieImage?: string;
  processedImage?: string;
  ocrResult?: Record<string, unknown>;
  aiReport?: {
    overallDecision?: "PASS" | "REVIEW" | "FAIL" | string;
    overallConfidence?: number;
    processingTimeMs?: number;
    validationPassed?: boolean;
    processingStage?: string;
    imageValidation?: {
      valid?: boolean;
      format?: string;
      blurScore?: number;
      brightness?: number;
      contrast?: number;
    } | null;
    documentIntelligence?: {
      documentDetected?: boolean;
      multipleDocuments?: boolean;
      rotation?: number;
      perspectiveCorrected?: boolean;
      confidence?: number;
      rawOcrText?: string;
      croppedImage?: string | null;
    } | null;
    fields?: Record<
      string,
      {
        entered?: string;
        detected?: string;
        matched?: boolean;
        confidence?: number;
      }
    >;
    warnings?: Array<{ code?: string; message?: string; field?: string | null }>;
    errors?: Array<{ code?: string; message?: string; field?: string | null }>;
  } | null;
  selfieCheck?: {
    cardDetected?: boolean;
    faceDetected?: boolean;
    confidence?: number;
    notes?: string;
  };
  tamperingDetected?: {
    edited?: boolean;
    photoshop?: boolean;
    missingRegions?: boolean;
    suspiciousModifications?: boolean;
    notes?: string;
  };
  adminDecision?: string;
  adminNotes?: string;
};

export function AiAnalysisDetails({ verification }: { verification: AiAnalysisData }) {
  if (!verification) {
    return <p className="text-sm text-muted-foreground">No AI analysis data available.</p>;
  }

  const {
    aiScore,
    matchPercentage,
    ocrAccuracy,
    imageQuality,
    forgeryRisk,
    aiNotes,
    frontCardImage,
    backCardImage,
    selfieImage,
    processedImage,
    aiReport,
    selfieCheck,
    tamperingDetected,
  } = verification;

  const decision = aiReport?.overallDecision || (aiScore !== undefined ? (aiScore >= 80 ? "PASS" : aiScore >= 50 ? "REVIEW" : "FAIL") : undefined);
  const confidence = aiReport?.overallConfidence ?? aiScore;

  return (
    <div className="space-y-6">
      {/* Metric Cards Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-muted/30 p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>AI Decision</span>
            <BrainCircuit className="h-4 w-4 text-[var(--gold)]" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            {decision === "PASS" && (
              <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> PASS
              </span>
            )}
            {decision === "REVIEW" && (
              <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4" /> REVIEW
              </span>
            )}
            {decision === "FAIL" && (
              <span className="inline-flex items-center gap-1 font-bold text-red-600 dark:text-red-400">
                <XCircle className="h-4 w-4" /> FAIL
              </span>
            )}
            {!decision && <span className="font-semibold text-muted-foreground">—</span>}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-muted/30 p-4">
          <div className="text-xs text-muted-foreground">Overall Confidence</div>
          <div className="mt-2 font-display text-2xl font-bold text-primary">
            {confidence !== undefined ? `${Math.round(confidence)}%` : "—"}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-muted/30 p-4">
          <div className="text-xs text-muted-foreground">OCR Accuracy</div>
          <div className="mt-2 font-display text-2xl font-bold text-primary">
            {ocrAccuracy !== undefined ? `${Math.round(ocrAccuracy)}%` : "—"}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-muted/30 p-4">
          <div className="text-xs text-muted-foreground">Field Match Rate</div>
          <div className="mt-2 font-display text-2xl font-bold text-primary">
            {matchPercentage !== undefined ? `${Math.round(matchPercentage)}%` : "—"}
          </div>
        </div>
      </div>

      {/* Secondary Metrics */}
      {(imageQuality !== undefined || forgeryRisk !== undefined || aiReport?.processingTimeMs) && (
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground rounded-lg border border-border bg-card p-3">
          {imageQuality !== undefined && (
            <div>Image Quality: <strong className="text-primary">{imageQuality}%</strong></div>
          )}
          {forgeryRisk !== undefined && (
            <div>
              Forgery Risk:{" "}
              <strong className={forgeryRisk > 30 ? "text-red-600" : "text-emerald-600"}>
                {forgeryRisk}%
              </strong>
            </div>
          )}
          {aiReport?.processingTimeMs !== undefined && (
            <div className="flex items-center gap-1 ml-auto">
              <Clock className="h-3.5 w-3.5" />
              <span>Processing time: {aiReport.processingTimeMs}ms</span>
            </div>
          )}
        </div>
      )}

      {/* Images Section */}
      {(frontCardImage || processedImage || selfieImage || backCardImage) && (
        <div className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Document & Verification Images
          </h4>
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {frontCardImage && (
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground font-medium">Original Front Card</span>
                <div className="overflow-hidden rounded-lg border border-border bg-muted">
                  <img
                    src={frontCardImage}
                    alt="Original Front Card"
                    className="max-h-48 w-full object-contain"
                  />
                </div>
              </div>
            )}

            {(processedImage || aiReport?.documentIntelligence?.croppedImage) && (
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground font-medium">
                  AI Processed / Corrected Card
                </span>
                <div className="overflow-hidden rounded-lg border border-emerald-500/30 bg-muted">
                  <img
                    src={processedImage || (aiReport?.documentIntelligence?.croppedImage as string)}
                    alt="Corrected Card"
                    className="max-h-48 w-full object-contain"
                  />
                </div>
              </div>
            )}

            {selfieImage && (
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground font-medium">Selfie Verification</span>
                <div className="overflow-hidden rounded-lg border border-border bg-muted">
                  <img
                    src={selfieImage}
                    alt="Selfie"
                    className="max-h-48 w-full object-contain"
                  />
                </div>
              </div>
            )}

            {backCardImage && (
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground font-medium">Back Card</span>
                <div className="overflow-hidden rounded-lg border border-border bg-muted">
                  <img
                    src={backCardImage}
                    alt="Back Card"
                    className="max-h-48 w-full object-contain"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Field Comparison Table */}
      {aiReport?.fields && Object.keys(aiReport.fields).length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <FileSearch className="h-4 w-4 text-[var(--gold)]" /> Field Extraction & Comparison
          </h4>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/60 text-muted-foreground uppercase font-semibold">
                <tr>
                  <th className="px-3 py-2">Field</th>
                  <th className="px-3 py-2">Entered Value</th>
                  <th className="px-3 py-2">Detected (OCR)</th>
                  <th className="px-3 py-2">Match</th>
                  <th className="px-3 py-2">Confidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {Object.entries(aiReport.fields).map(([fieldName, info]) => (
                  <tr key={fieldName}>
                    <td className="px-3 py-2 font-medium capitalize text-primary">
                      {fieldName.replace(/([A-Z])/g, " $1")}
                    </td>
                    <td className="px-3 py-2 font-mono text-muted-foreground">
                      {info.entered || "—"}
                    </td>
                    <td className="px-3 py-2 font-mono text-muted-foreground">
                      {info.detected || "—"}
                    </td>
                    <td className="px-3 py-2">
                      {info.matched ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Match
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                          <XCircle className="h-3.5 w-3.5" /> Mismatch
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {info.confidence !== undefined ? `${Math.round(info.confidence)}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Raw OCR Text */}
      {aiReport?.documentIntelligence?.rawOcrText && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Extracted Raw OCR Text
          </h4>
          <pre className="max-h-40 overflow-auto rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs text-muted-foreground whitespace-pre-wrap">
            {aiReport.documentIntelligence.rawOcrText}
          </pre>
        </div>
      )}

      {/* Selfie Check & Tampering Checks */}
      {(selfieCheck || tamperingDetected) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {selfieCheck && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <UserCheck className="h-4 w-4 text-[var(--gold)]" /> Selfie Check Details
              </div>
              <div className="text-xs text-muted-foreground space-y-1">
                <div>Face Detected: <strong>{selfieCheck.faceDetected ? "Yes" : "No"}</strong></div>
                <div>Card Detected: <strong>{selfieCheck.cardDetected ? "Yes" : "No"}</strong></div>
                {selfieCheck.confidence !== undefined && (
                  <div>Confidence: <strong>{selfieCheck.confidence}%</strong></div>
                )}
                {selfieCheck.notes && <div className="mt-1 italic">{selfieCheck.notes}</div>}
              </div>
            </div>
          )}

          {tamperingDetected && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <ShieldAlert className="h-4 w-4 text-amber-500" /> Tampering Detection
              </div>
              <div className="text-xs text-muted-foreground space-y-1">
                <div>Digital Edit: <strong>{tamperingDetected.edited ? "Detected" : "Clean"}</strong></div>
                <div>Photoshop Trace: <strong>{tamperingDetected.photoshop ? "Detected" : "None"}</strong></div>
                <div>Suspicious Modifications: <strong>{tamperingDetected.suspiciousModifications ? "Yes" : "None"}</strong></div>
                {tamperingDetected.notes && <div className="mt-1 italic">{tamperingDetected.notes}</div>}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Warnings & Errors */}
      {((aiReport?.warnings && aiReport.warnings.length > 0) ||
        (aiReport?.errors && aiReport.errors.length > 0) ||
        aiNotes) && (
        <div className="space-y-2">
          {aiNotes && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 dark:border-blue-900 dark:bg-blue-950/20 dark:text-blue-300">
              <strong>AI Notes:</strong> {aiNotes}
            </div>
          )}
          {aiReport?.warnings?.map((w, i) => (
            <div
              key={i}
              className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/20 dark:text-amber-300"
            >
              <strong>Warning [{w.code || "AI"}]:</strong> {w.message}
            </div>
          ))}
          {aiReport?.errors?.map((e, i) => (
            <div
              key={i}
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/20 dark:text-red-300"
            >
              <strong>Error [{e.code || "AI"}]:</strong> {e.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
