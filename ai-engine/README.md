# Karate AI Verification Engine

Enterprise AI Verification Engine for **Karate Mastery Hub**.

> **Phase 2.3–2.5 — Field Extraction, Verification & Decision.** The engine now
> extracts structured fields from raw OCR text (rule-based regex provider),
> normalizes them (Arabic/English, dates, belt/grade/region synonyms), and
> compares entered vs detected values with a rule-based verification matcher
> that produces per-field confidence. Confidence is a weighted average and the
> engine derives a final `PASS` / `REVIEW` / `FAIL` decision. All of this stays
> behind provider interfaces — no custom AI model yet. Semantic matching and
> model inference remain placeholder providers.

---

## 1. Why a separate microservice?

The website and the AI engine are **two independent services** that communicate
only over REST. This decouples the evolution of the AI (which will eventually
host our own trained verification model) from the website.

| Responsibility | Website | AI Engine |
| --- | --- | --- |
| Authentication / Registration | ✅ | — |
| Uploading images | ✅ | — |
| Displaying results | ✅ | — |
| Admin approval | ✅ | — |
| Reading the ID card | — | ✅ |
| Extracting information | — | ✅ |
| Comparing with user data | — | ✅ |
| Confidence scores | — | ✅ |
| Structured report | — | ✅ |

**The website never imports AI code directly.** It only calls the AI REST API.

---

## 2. Architecture

```
ai-engine/
├── app/            # Composition root: DI container + FastAPI app factory
├── api/            # HTTP layer: routers, middleware (auth, request-id, errors)
├── services/       # Use-case orchestration (verification, confidence, decision)
├── models/         # Internal domain models (RefereeCard, ExtractedField, ...)
├── dto/            # Public API contracts (request/response, enums)
├── pipelines/      # 8-step verification pipeline (validation first) + step interfaces
├── providers/      # Pluggable backends (image-validation, OCR, semantic, normalizer, model)
├── config/         # Pydantic-validated environment settings
├── tests/          # pytest unit + API integration tests
└── main.py         # uvicorn entry point
```

### Dependency flow

```
API (router)
   │  depends only on service interfaces
   ▼
Services (VerificationService, ConfidenceService, DecisionService)
   │  depends only on pipeline + providers + presenter
   ▼
Pipeline (8 steps: validate → preprocess → understand → extract → normalize → match → confidence → decide)
   │  depends only on provider interfaces
   ▼
Providers (ImageValidation / OCR / Semantic / Normalizer / Model) — pluggable backends
```

The **DI container** (`app/container.py`) is the composition root. It builds
concrete implementations from configuration. Nothing in the domain or API layer
constructs its dependencies directly.

---

## 3. REST API

### `POST /api/v1/verify-card`

**Request** — `multipart/form-data`

| Field | Type | Description |
| --- | --- | --- |
| `image` | file | The uploaded referee ID card image |
| `registrationData` | string (JSON) | User-entered fields to compare |

Example `registrationData`:
```json
{
  "fullName": "طارق محمد",
  "fileNumber": "12345",
  "birthDate": "1990-01-01",
  "belt": "2 Dan",
  "refereeGrade": "National",
  "region": "Cairo",
  "cardSeason": "2025-2026",
  "renewalDate": "2026-01-01"
}
```

**Response** — structured verification report:
```json
{
  "overallDecision": "PASS",
  "overallConfidence": 98.4,
  "processingTimeMs": 840,
  "validationPassed": true,
  "processingStage": "decision_generation",
  "imageValidation": {
    "valid": true,
    "format": "jpeg",
    "rotation": 0,
    "blurScore": 412.7,
    "brightness": 152.3,
    "contrast": 48.6,
    "noiseLevel": 0.12,
    "imageWidth": 800,
    "imageHeight": 600
  },
  "fields": {
    "fullName": {
      "entered": "طارق محمد",
      "detected": "طارق محمد",
      "matched": true,
      "confidence": 99.4
    },
    "fileNumber": {
      "entered": "12345",
      "detected": "12345",
      "matched": true,
      "confidence": 100.0
    }
  },
  "warnings": [],
  "errors": []
}
```

If image validation fails, the pipeline **stops before OCR** and returns
`validationPassed: false`, `processingStage: "image_validation"`, and
`overallDecision: "FAIL"` with the validation errors — but still with HTTP 200
(the engine reports; it never rejects via HTTP).

### `GET /api/v1/health`

Liveness + active provider configuration.

### `GET /health` and `GET /ready`

Root-level liveness (`/health`) and readiness (`/ready`) probes. Exposed at the
root (no `/api/v1` prefix) so orchestrators (Kubernetes, load balancers, uptime
checks) can reach them **without an API key**. They return the same payload as
`/api/v1/health`.

### Auth

All endpoints except `/health` require the `X-API-Key` header matching
`AI_API_KEY`.

---

## 4. The pipeline (image validation first, then the core 7 steps)

0. **Image validation (Phase 2.1)** — checks the image exists, has a supported
   format (jpg/jpeg/png/webp), meets minimum resolution, is not blurry or
   over/under-exposed, has acceptable contrast and noise, and detects + auto-
   rotates orientation. If validation fails, the pipeline **stops before
   OCR** and `overallDecision` becomes `FAIL`.
1. **Image preprocessing** — resize, denoise, deskew, contrast, binarization
2. **Document understanding (Phase 2.2)** — detects the referee card, locates
   it (bounding box), corrects perspective, crops, auto-rotates and runs OCR
   (EasyOCR) on the corrected card. Returns raw OCR text + detection metadata.
   No structured-field extraction yet.
3. **Field extraction (Phase 2.3)** — turns the raw OCR text into structured
   field values using a rule-based provider (label-based → regex → positional
   fallbacks for the 8 canonical fields).
4. **Field normalization (Phase 2.3)** — Arabic/English folding, whitespace,
   case, date canonicalization, and belt / referee-grade / region synonyms.
5. **Field verification (Phase 2.5)** — compares entered vs detected values
   with the rule-based `VerificationMatcherProvider`, producing a `FieldComparison`
   (matched, similarity, confidence, notes) per field.
6. **Confidence calculation (Phase 2.4)** — per-field confidence from the
   matcher; overall confidence is the **weighted** average using the configurable
   field weights.
7. **Decision generation** — `PASS` / `REVIEW` / `FAIL` from the overall
   confidence.

Each step is an interface (`pipelines/steps.py`) with a pluggable
implementation. The engine only **reports** — it never approves or rejects.

---

## 5. Field normalization

The normalizer collapses different representations of the same value into a
canonical token. Examples the engine must handle:

- `طارق` / `الطارق` / `طارق محمد` / `طارق  محمد` (Arabic variants + spacing)
- `2 Dan` / `Second Dan` / `دان 2` (belt/grade synonyms)
- Date format differences (`01/01/1990` vs `1990-01-01`)
- Whitespace / capitalization / common OCR mistakes

This is implemented behind the `NormalizerProvider` interface by the
`RuleNormalizerProvider` (Phase 2.3): it folds Arabic diacritics/hamza variants,
collapses whitespace, canonicalizes dates to `YYYY-MM-DD`, and maps belt /
referee-grade / region synonyms to canonical tokens.

---

## 6. Providers — future model integration

The engine is built so real models can be plugged in **without changing the
website or the pipeline**. All AI capabilities are behind provider interfaces:

| Capability | Interface | Backends |
| --- | --- | --- |
| Image validation (Phase 2.1) | `ImageValidationProvider` | **OpenCV** (default), placeholder |
| Document intelligence (Phase 2.2) | `DocumentIntelligenceProvider` | **OpenCV + EasyOCR** (default), placeholder |
| Field extraction (Phase 2.3) | `FieldExtractionProvider` | **Regex** (default), placeholder |
| Normalization (Phase 2.3) | `NormalizerProvider` | **Rule** (default), placeholder |
| Field verification (Phase 2.5) | `VerificationMatcherProvider` | **Rule** (default), placeholder |
| OCR / text extraction | `OcrProvider` | placeholder (Tesseract, custom CNN later) |
| Semantic matching | `SemanticMatcherProvider` | Sentence-transformers, embeddings (future) |
| Generic model | `ModelProvider` | PyTorch, TensorFlow, ONNX, HuggingFace (future) |

To add a real backend, implement the interface and register it in the DI
container (`app/container.py`). The rest of the engine is unchanged.

---

## 7. Configuration

Copy `.env.example` to `.env`. Key variables:

| Variable | Purpose |
| --- | --- |
| `AI_API_KEY` | Shared secret for the website ↔ engine auth |
| `AI_IMAGE_VALIDATION_PROVIDER` | `opencv` (default, Phase 2.1) or `placeholder` |
| `AI_DOCUMENT_INTELLIGENCE_PROVIDER` | `easyocr` (default, Phase 2.2) or `placeholder` |
| `AI_FIELD_EXTRACTION_PROVIDER` | `regex` (default, Phase 2.3) or `placeholder` |
| `AI_NORMALIZER_PROVIDER` | `rule` (default, Phase 2.3) or `placeholder` |
| `AI_VERIFICATION_MATCHER_PROVIDER` | `rule` (default, Phase 2.5) or `placeholder` |
| `AI_OCR_PROVIDER` | `placeholder` (Phase 1) |
| `AI_SEMANTIC_MATCHER_PROVIDER` | `placeholder` (Phase 1) |
| `AI_MODEL_PROVIDER` | `placeholder` (Phase 1) |
| `FILE_NUMBER_WEIGHT` | Weight for `fileNumber` in overall confidence (default 40) |
| `FULL_NAME_WEIGHT` | Weight for `fullName` (default 25) |
| `BIRTH_DATE_WEIGHT` | Weight for `birthDate` (default 15) |
| `BELT_WEIGHT` | Weight for `belt` (default 10) |
| `REFEREE_GRADE_WEIGHT` | Weight for `refereeGrade` (default 5) |
| `REGION_WEIGHT` | Weight for `region` (default 5) |
| `AI_DECISION_PASS_THRESHOLD` | Confidence ≥ this → `PASS` |
| `AI_DECISION_REVIEW_THRESHOLD` | Confidence ≥ this → `REVIEW` |

All values are validated by Pydantic at startup.

---

## 8. Running & testing

Requires Python 3.11+.

```bash
# 1. Create a virtual environment
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

# 2. Install
pip install -r requirements.txt

# 3. Configure
cp .env.example .env             # set a real AI_API_KEY

# 4. Run
uvicorn app.main:app --reload --port 8000
# (or the legacy entry point: uvicorn main:app --reload --port 8000)

# 5. Test
pytest
# Type-check (strict)
mypy app api config dto models pipelines providers services tests main.py
```

Open the interactive docs at `http://localhost:8000/docs` (development only).

---

## 9. Website integration (Phase 3)

The Node.js website talks to this engine **only** through the REST API. The
server-side adapter lives in `src/lib/api/ai-engine.ts` in the website and:

1. Converts the uploaded front-card image + registration data to
   `multipart/form-data`.
2. Sends it to `POST /api/v1/verify-card` using the shared `X-API-Key`.
3. Stores the structured report (`aiReport`) and the corrected card image
   (`processedImage`) on the `VerificationRequest` document in MongoDB.
4. Surfaces the full AI analysis (validation, document intelligence/OCR,
   extracted fields, comparison, confidence, decision, reasons, processing
   times) in the admin Verification Center and the referee's verification page.

The website never imports engine code or providers directly. The browser never
sees the AI Engine URL or API key — all AI traffic is routed through the Node
backend. Configure the connection with `AI_ENGINE_URL` and `AI_ENGINE_API_KEY`
(see `ENV_SETUP.md`).
