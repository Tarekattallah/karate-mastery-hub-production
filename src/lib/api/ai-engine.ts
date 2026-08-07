// Server-only AI Engine client.
//
// The Karate website NEVER talks to the AI Engine directly from the browser.
// All AI verification is routed through the Node backend, which acts as the
// only gateway to the AI Engine REST API. This keeps the AI Engine URL and API
// key server-side, and keeps a single source of truth for verification.
//
// Flow:
//   Website (browser)  ->  Node backend (this client)  ->  AI Engine REST API
//                                                          ->  MongoDB
//
// Current scope: the front referee card image is sent to the AI Engine for
// document intelligence (detection + OCR) and structured verification. The
// back card and selfie are stored in MongoDB now and will be consumed by the
// AI Engine in future phases (face / fraud / tampering detection).

export type AiEngineError = {
  code: string;
  message: string;
  field?: string | null;
};

export type AiImageValidation = {
  valid: boolean;
  format: string;
  rotation: number;
  blurScore: number;
  brightness: number;
  contrast: number;
  noiseLevel: number;
  imageWidth: number;
  imageHeight: number;
};

export type AiBoundingBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type AiDocumentIntelligence = {
  documentDetected: boolean;
  multipleDocuments: boolean;
  boundingBox: AiBoundingBox | null;
  rotation: number;
  perspectiveCorrected: boolean;
  confidence: number;
  rawOcrText: string;
  croppedImage: string | null;
};

export type AiFieldResult = {
  entered: string;
  detected: string;
  matched: boolean;
  confidence: number;
};

export type AiEngineReport = {
  overallDecision: "PASS" | "REVIEW" | "FAIL";
  overallConfidence: number;
  processingTimeMs: number;
  validationPassed: boolean;
  processingStage: string;
  imageValidation: AiImageValidation | null;
  documentIntelligence: AiDocumentIntelligence | null;
  fields: Record<string, AiFieldResult>;
  warnings: AiEngineError[];
  errors: AiEngineError[];
};

function aiEngineUrl(): string {
  return process.env.AI_ENGINE_URL?.replace(/\/+$/, "") || "http://localhost:8000";
}

function aiEngineApiKey(): string {
  const key = process.env.AI_ENGINE_API_KEY;
  if (!key) {
    throw new Error(
      "AI_ENGINE_API_KEY is not configured. Set it to the AI Engine's shared API key.",
    );
  }
  return key;
}

/**
 * Sends a referee card image + registration data to the AI Engine's
 * `POST /api/v1/verify-card` endpoint and returns the structured report.
 *
 * `imageBytes` is the raw front-card image bytes. `registrationData` is the
 * user-entered referee data (the same fields the AI Engine compares against
 * the card).
 */
export async function verifyCardWithAiEngine(
  imageBytes: Uint8Array,
  registrationData: Record<string, unknown>,
): Promise<AiEngineReport> {
  const body = new FormData();
  body.append("image", new Blob([imageBytes as BlobPart], { type: "image/jpeg" }), "card.jpg");
  body.append("registrationData", JSON.stringify(registrationData));

  let response: Response;
  try {
    response = await fetch(`${aiEngineUrl()}/api/v1/verify-card`, {
      method: "POST",
      headers: { "X-API-Key": aiEngineApiKey() },
      body,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "AI Engine unreachable";
    throw new Error(`AI Engine request failed: ${message}`);
  }

  if (!response.ok) {
    let detail = `AI Engine returned HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (typeof body?.detail === "string") detail = body.detail;
      else if (typeof body?.detail === "object" && body?.detail?.message) {
        detail = body.detail.message;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(detail);
  }

  return (await response.json()) as AiEngineReport;
}
