# AI Engine — Phase TODO

## Phase 1 — Architecture (DONE)
- [x] 1. Create `smoke_test.py` (read-only architecture smoke test)
- [x] 2. Run the smoke test (34/34 PASS — fixed /docs auth-bypass middleware)
- [x] 3. Run the full pytest suite (15/15 passed)
- [x] 4. Generate the final Smoke Test Report (34/34 smoke checks + live uvicorn verified)

## Phase 2.1 — Image Validation (DONE)
- [x] 1. Define `ImageValidationReport` domain model (`models/image_validation.py`)
- [x] 2. Define `ImageValidationProvider` interface (`providers/base.py`)
- [x] 3. Implement `OpenCVImageValidationProvider` (no AI model) with:
      - Image exists / decodes
      - Supported format (jpg/jpeg/png/webp)
      - Minimum resolution
      - Blur detection (Laplacian variance)
      - Brightness / exposure
      - Contrast
      - Noise estimation
      - Rotation detection + automatic rotation
- [x] 4. Add `ImageValidationStep` to the pipeline (runs before OCR)
- [x] 5. Short-circuit pipeline on validation failure (before OCR)
- [x] 6. Track per-stage processing times (`ctx.processing_times`)
- [x] 7. Store `ctx.original_image`, `ctx.processed_image`, `ctx.validation_report`
- [x] 8. Wire provider + step in the DI container and settings
- [x] 9. Extend response DTO with `validationPassed`, `processingStage`, `overallDecision=FAIL`
- [x] 10. Add unit tests
- [x] 11. Add API tests
- [x] 12. Update README and TODO
- [x] 13. Run mypy and pytest

## Phase 2.2 — Document Intelligence (DONE)
- [x] 1. Define `DocumentIntelligenceReport` domain model (`models/document_intelligence.py`)
- [x] 2. Define `DocumentIntelligenceProvider` interface (`providers/base.py`)
- [x] 3. Implement `EasyOCRDocumentIntelligenceProvider` (OpenCV + EasyOCR) with:
      - Detect whether a referee card exists
      - Detect multiple cards
      - Locate the card (bounding box)
      - Correct perspective
      - Crop the card
      - Automatically rotate the card
      - Run OCR on the corrected card (EasyOCR)
      - Return raw OCR text (no structured extraction)
- [x] 4. Add `PlaceholderDocumentIntelligenceProvider`
- [x] 5. Export provider + model from packages
- [x] 6. Add `document_intelligence_provider` setting (`AI_DOCUMENT_INTELLIGENCE_PROVIDER`)
- [x] 7. Wire provider + step in the DI container (replaces OcrProvider in DocumentUnderstandingStep)
- [x] 8. Store report in `PipelineContext` and set `ctx.card.raw_text`
- [x] 9. Extend `VerificationReport` + response DTO with document intelligence result
- [x] 10. Map document intelligence in presenter
- [x] 11. Add EasyOCR to requirements.txt + pyproject.toml
- [x] 12. Add unit tests for the document intelligence provider
- [x] 13. Add API tests
- [x] 14. Update smoke test
- [x] 15. Update README and TODO
- [x] 16. Run ruff, mypy, pytest, smoke_test

## Phase 2.3 — Structured Field Extraction (DONE)
- [x] 1. Add `FieldExtractionProvider` interface (`providers/base.py`)
- [x] 2. Implement hybrid extractor (label-based + regex + positional) in `providers/regex_extraction.py`
- [x] 3. Add `PlaceholderFieldExtractionProvider`
- [x] 4. Wire `field_extraction_provider` setting (`AI_FIELD_EXTRACTION_PROVIDER`, default `regex`)
- [x] 5. Update `FieldExtractionStep` to use the provider
- [x] 6. Add unit tests

## Phase 2.4 — Normalization & Confidence (DONE)
- [x] 1. Enhance `NormalizerProvider` with Arabic/English, Unicode, whitespace, dates, belt/grade/region synonyms (`providers/normalizer.py`)
- [x] 2. Add `PlaceholderNormalizer`
- [x] 3. Move field weights into configuration (`config/settings.py`)
- [x] 4. Update `ConfidenceCalculationStep` to compute weighted overall confidence
- [x] 5. Add unit tests

## Phase 2.5 — Verification & Decision (DONE)
- [x] 1. Add `VerificationMatcherProvider` interface (`providers/base.py`)
- [x] 2. Implement rule-based matcher (exact, normalized, similarity, confidence) in `providers/rule_verification.py`
- [x] 3. Add `PlaceholderVerificationMatcherProvider`
- [x] 4. Wire `verification_matcher_provider` setting (`AI_VERIFICATION_MATCHER_PROVIDER`, default `rule`)
- [x] 5. Update `SemanticMatchingStep` to use the matcher and store `FieldComparison`
- [x] 6. Add unit tests
