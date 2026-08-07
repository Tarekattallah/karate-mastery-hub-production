"""Placeholder provider implementations.

These satisfy the provider interfaces so the Phase-1 engine is runnable and
testable end-to-end. They are explicitly NOT real AI — they return empty/neutral
values and log a clear notice. Real implementations (OpenCV, Tesseract, PyTorch,
TensorFlow, ONNX, HuggingFace) will replace them behind the same interfaces in
later phases without changing the pipeline or the website.
"""

from __future__ import annotations

import logging
from typing import Any

from models.document_intelligence import DocumentIntelligenceReport
from models.field_comparison import FieldComparison
from models.image_validation import ImageValidationReport
from providers.base import (
    DocumentIntelligenceProvider,
    FieldExtractionProvider,
    ImageValidationProvider,
    NormalizerProvider,
    OcrProvider,
    SemanticMatcherProvider,
    VerificationMatcherProvider,
)

logger = logging.getLogger(__name__)

_PLACEHOLDER_NOTICE = (
    "Placeholder provider is active. Configure a real provider (AI_OCR_PROVIDER, "
    "AI_SEMANTIC_MATCHER_PROVIDER, AI_NORMALIZER_PROVIDER) to enable real extraction."
)


class PlaceholderImageValidationProvider(ImageValidationProvider):
    """Returns a neutral, pass-through report. Real validation is OpenCV (Phase 2.1)."""

    name = "placeholder"

    async def validate(
        self, image: bytes, options: dict[str, Any] | None = None
    ) -> ImageValidationReport:
        logger.warning(_PLACEHOLDER_NOTICE)
        if not image:
            report = ImageValidationReport()
            report.add_error("IMAGE_MISSING", "No image bytes provided")
            return report
        return ImageValidationReport(valid=True, format="png")


class PlaceholderOcrProvider(OcrProvider):
    """Returns an empty text result. Real OCR is implemented in a later phase."""

    name = "placeholder"

    async def recognize(self, image: bytes, options: dict[str, Any] | None = None) -> str:
        logger.warning(_PLACEHOLDER_NOTICE)
        return ""


class PlaceholderDocumentIntelligenceProvider(DocumentIntelligenceProvider):
    """Returns a neutral document-intelligence report. Real detection is Phase 2.2."""

    name = "placeholder"

    async def analyze(
        self, image: bytes, options: dict[str, Any] | None = None
    ) -> DocumentIntelligenceReport:
        logger.warning(_PLACEHOLDER_NOTICE)
        report = DocumentIntelligenceReport()
        if not image:
            report.add_error("IMAGE_MISSING", "No image bytes provided")
        return report


class PlaceholderSemanticMatcher(SemanticMatcherProvider):
    """Returns a neutral 0.0 confidence. Real semantic matching is future work."""

    name = "placeholder"

    async def match(
        self,
        entered: str,
        detected: str,
        options: dict[str, Any] | None = None,
    ) -> float:
        logger.warning(_PLACEHOLDER_NOTICE)
        return 0.0


class PlaceholderNormalizer(NormalizerProvider):
    """Returns the value unchanged (identity). Real normalization is future work."""

    name = "placeholder"

    async def normalize(
        self,
        value: str,
        field_name: str,
        options: dict[str, Any] | None = None,
    ) -> str:
        logger.warning(_PLACEHOLDER_NOTICE)
        return value


class PlaceholderFieldExtractionProvider(FieldExtractionProvider):
    """Returns an empty extraction. Real extraction is implemented in Phase 2.3."""

    name = "placeholder"

    async def extract(
        self, raw_text: str, options: dict[str, Any] | None = None
    ) -> dict[str, str]:
        logger.warning(_PLACEHOLDER_NOTICE)
        return {}


class PlaceholderVerificationMatcherProvider(VerificationMatcherProvider):
    """Returns a neutral comparison. Real verification is implemented in Phase 2.3."""

    name = "placeholder"

    async def compare(
        self,
        entered: str,
        detected: str,
        field_name: str,
        options: dict[str, Any] | None = None,
    ) -> FieldComparison:
        logger.warning(_PLACEHOLDER_NOTICE)
        return FieldComparison(
            enteredValue=entered or "",
            detectedValue=detected or "",
            matched=False,
            similarity=0.0,
            confidence=0.0,
            notes=["Placeholder verification provider."],
        )


class PlaceholderModelProvider:
    """Placeholder for the generic model-loading capability."""

    name = "placeholder"

    def load(self, model_path: str) -> Any:
        logger.warning(_PLACEHOLDER_NOTICE)
        return None

    async def predict(self, model: Any, input: Any) -> Any:
        logger.warning(_PLACEHOLDER_NOTICE)
        return None
