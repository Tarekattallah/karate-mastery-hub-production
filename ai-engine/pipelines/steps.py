"""Pipeline step interfaces and concrete step implementations.

Each step is an interface (`PipelineStep`) with a concrete implementation that
uses the configured providers. The pipeline orchestrator runs these in order
and controls the shared context.
"""

from __future__ import annotations

import time
from abc import ABC, abstractmethod
from typing import Any

from dto.enums import Decision, FieldName
from models.referee_card import CardField
from pipelines.context import PipelineContext
from providers.base import (
    DocumentIntelligenceProvider,
    FieldExtractionProvider,
    ImageValidationProvider,
    NormalizerProvider,
    VerificationMatcherProvider,
)


class PipelineStep(ABC):
    """Base interface for a single pipeline step."""

    name: str = "base"

    @abstractmethod
    async def run(self, ctx: PipelineContext) -> None:
        """Execute this step against the shared context."""
        raise NotImplementedError


# ---------------------------------------------------------------------------
# Step 0 (Phase 2.1) — Image validation (runs before OCR)
# ---------------------------------------------------------------------------
class ImageValidationStep(PipelineStep):
    """Validates the quality of the uploaded image before any OCR.

    Uses the configured `ImageValidationProvider`. If the report is not valid
    (or the image could not be decoded), it records errors, sets
    `ctx.stop = True` and sets `report.processing_stage = "image_validation"`
    so the pipeline short-circuits BEFORE OCR.
    """

    name = "image_validation"

    def __init__(self, validation_provider: ImageValidationProvider) -> None:
        self._validator = validation_provider

    async def run(self, ctx: PipelineContext) -> None:
        start = time.perf_counter()
        ctx.original_image = ctx.image_bytes
        report = await self._validator.validate(
            ctx.image_bytes,
            options={"filename": ctx.options.get("filename")},
        )
        ctx.validation_report = report
        ctx.processing_times["image_validation"] = _elapsed_ms(start)

        # Mirror report data into the verification report.
        ctx.report.validation_passed = report.valid
        ctx.report.processing_stage = "image_validation"
        ctx.report.image_validation = {
            "valid": report.valid,
            "format": report.format,
            "rotation": report.rotation,
            "blurScore": report.blurScore,
            "brightness": report.brightness,
            "contrast": report.contrast,
            "noiseLevel": report.noiseLevel,
            "imageWidth": report.imageWidth,
            "imageHeight": report.imageHeight,
        }

        for w in report.warnings:
            ctx.report.add_warning(w["code"], w["message"])
        for e in report.errors:
            ctx.report.add_error(e["code"], e["message"])

        if report.processedImage:
            ctx.processed_image = report.processedImage
        else:
            ctx.processed_image = ctx.image_bytes

        if not report.valid:
            ctx.report.overall_decision = Decision.FAIL
            ctx.stop = True


# ---------------------------------------------------------------------------
# Step 1 — Image preprocessing
# ---------------------------------------------------------------------------
class ImagePreprocessingStep(PipelineStep):
    """Prepares the raw image for downstream understanding.

    Phase 1: validates the image is present and records its size. Real
    preprocessing (resize, denoise, deskew, contrast, binarization) will be
    implemented behind this interface in a future phase.
    """

    name = "image_preprocessing"

    async def run(self, ctx: PipelineContext) -> None:
        if not ctx.image_bytes:
            ctx.report.add_error("IMAGE_MISSING", "No image bytes provided for preprocessing")
            return
        ctx.report.add_warning("PREPROCESSING_PLACEHOLDER", "Preprocessing is a placeholder")


# ---------------------------------------------------------------------------
# Step 2 — Document understanding
# ---------------------------------------------------------------------------
class DocumentUnderstandingStep(PipelineStep):
    """Understands the layout/structure of the ID card.

    Phase 2.2: uses the configured `DocumentIntelligenceProvider` to detect the
    card, locate it, correct perspective, crop, auto-rotate and run OCR — all
    in one stage. The report (bounding box, rotation, raw OCR text, confidence)
    is stored on the context; the raw OCR text is also mirrored into
    `ctx.card.raw_text` for downstream steps.
    """

    name = "document_understanding"

    def __init__(self, document_intelligence_provider: DocumentIntelligenceProvider) -> None:
        self._document_intelligence = document_intelligence_provider

    async def run(self, ctx: PipelineContext) -> None:
        if not ctx.image_bytes:
            return
        start = time.perf_counter()
        report = await self._document_intelligence.analyze(ctx.image_bytes, ctx.options)
        ctx.document_intelligence_report = report
        ctx.processing_times["document_understanding"] = _elapsed_ms(start)

        ctx.card.raw_text = report.rawOcrText

        # Mirror detection results into the verification report.
        ctx.report.processing_stage = "document_understanding"
        ctx.report.document_intelligence = {
            "documentDetected": report.documentDetected,
            "multipleDocuments": report.multipleDocuments,
            "boundingBox": report.boundingBox.to_dict() if report.boundingBox else None,
            "rotation": report.rotation,
            "perspectiveCorrected": report.perspectiveCorrected,
            "confidence": report.confidence,
            "rawOcrText": report.rawOcrText,
            "croppedImage": report.croppedImage,
        }

        for w in report.warnings:
            ctx.report.add_warning(w["code"], w["message"])
        for e in report.errors:
            ctx.report.add_error(e["code"], e["message"])


# ---------------------------------------------------------------------------
# Step 3 — Field extraction
# ---------------------------------------------------------------------------
class FieldExtractionStep(PipelineStep):
    """Extracts individual semantic fields from the understood document.

    Phase 2.3: uses the configured `FieldExtractionProvider` to turn the raw OCR
    text into structured field values. Missing fields are omitted from the card
    (they simply won't be compared downstream).
    """

    name = "field_extraction"

    def __init__(self, extraction_provider: FieldExtractionProvider) -> None:
        self._extractor = extraction_provider

    async def run(self, ctx: PipelineContext) -> None:
        raw_text = ctx.card.raw_text
        extracted = await self._extractor.extract(raw_text, ctx.options)
        for field in FieldName:
            label = field.value
            value = extracted.get(label, "")
            ctx.card.add_field(
                CardField(
                    name=label,
                    value=value,
                    confidence=100.0 if value else 0.0,
                    source="regex" if value else "placeholder",
                )
            )


# ---------------------------------------------------------------------------
# Step 4 — Field normalization
# ---------------------------------------------------------------------------
class FieldNormalizationStep(PipelineStep):
    """Normalizes detected and user-entered field values.

    Uses the configured NormalizerProvider per field. This is the step that
    will make `طارق` / `الطارق` / `2 Dan` / `Second Dan` / `دان 2` all
    collapse to the same canonical token.
    """

    name = "field_normalization"

    def __init__(self, normalizer: NormalizerProvider) -> None:
        self._normalizer = normalizer

    async def run(self, ctx: PipelineContext) -> None:
        reg = ctx.registration_data
        for field in FieldName:
            label = field.value
            raw = _get_registration_value(reg, label)
            if raw:
                ctx.normalized_registration[label] = await self._normalizer.normalize(
                    raw, label, ctx.options
                )
        for label, card_field in ctx.card.fields.items():
            if card_field.value:
                ctx.normalized_detected[label] = await self._normalizer.normalize(
                    card_field.value, label, ctx.options
                )


def _get_registration_value(reg: Any, label: str) -> str:
    return str(getattr(reg, label, "") or "")


# ---------------------------------------------------------------------------
# Step 5 — Field verification (comparison)
# ---------------------------------------------------------------------------
class SemanticMatchingStep(PipelineStep):
    """Compares entered vs detected values using the VerificationMatcherProvider.

    Phase 2.3-2.5: produces a per-field `FieldComparison` (matched, similarity,
    confidence, notes) and stores it on the context. The overall confidence is
    derived from the weighted per-field confidence in a later step.
    """

    name = "semantic_matching"

    def __init__(self, matcher: VerificationMatcherProvider) -> None:
        self._matcher = matcher

    async def run(self, ctx: PipelineContext) -> None:
        for label in ctx.normalized_registration:
            entered = ctx.normalized_registration[label]
            detected = ctx.normalized_detected.get(label, "")
            comparison = await self._matcher.compare(entered, detected, label, ctx.options)
            ctx.field_comparisons[label] = comparison
            ctx.match_scores[label] = comparison.confidence


# ---------------------------------------------------------------------------
# Step 6 — Confidence calculation
# ---------------------------------------------------------------------------
class ConfidenceCalculationStep(PipelineStep):
    """Computes per-field and overall confidence scores.

    Phase 2.4: per-field confidence comes from the field comparisons; the
    overall confidence is a weighted average (weights from config). Missing
    fields are excluded from the weighted average.
    """

    name = "confidence_calculation"

    def __init__(self, field_weights: dict[str, float] | None = None) -> None:
        self._weights = field_weights or {}

    async def run(self, ctx: PipelineContext) -> None:
        if not ctx.field_comparisons:
            ctx.report.overall_confidence = 0.0
            return

        # Write per-field results into the report.
        for label, comparison in ctx.field_comparisons.items():
            ctx.report.add_field_result(
                label,
                {
                    "entered": comparison.enteredValue,
                    "detected": comparison.detectedValue,
                    "matched": comparison.matched,
                    "confidence": comparison.confidence,
                },
            )

        # Weighted overall confidence.
        total_weight = 0.0
        weighted_sum = 0.0
        for label, comparison in ctx.field_comparisons.items():
            weight = self._weights.get(label, 1.0)
            total_weight += weight
            weighted_sum += comparison.confidence * weight
        if total_weight <= 0:
            ctx.report.overall_confidence = 0.0
            return
        ctx.report.overall_confidence = round(weighted_sum / total_weight, 2)


# ---------------------------------------------------------------------------
# Step 7 — Decision generation
# ---------------------------------------------------------------------------
class DecisionGenerationStep(PipelineStep):
    """Derives the final overall decision (PASS / REVIEW / FAIL) from confidence."""

    name = "decision_generation"

    def __init__(self, pass_threshold: float, review_threshold: float) -> None:
        self._pass_threshold = pass_threshold
        self._review_threshold = review_threshold

    async def run(self, ctx: PipelineContext) -> None:
        confidence = ctx.report.overall_confidence
        if confidence >= self._pass_threshold:
            ctx.report.overall_decision = Decision.PASS
        elif confidence >= self._review_threshold:
            ctx.report.overall_decision = Decision.REVIEW
        else:
            ctx.report.overall_decision = Decision.FAIL


def _elapsed_ms(start: float) -> int:
    return int((time.perf_counter() - start) * 1000)
