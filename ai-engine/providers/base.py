"""Provider interfaces (abstract contracts).

Each provider is a small, single-responsibility capability. The pipeline and
services depend only on these interfaces, never on concrete implementations.
This is what makes the engine future-proof: a new OCR engine or model framework
is a new provider implementation, not a rewrite of the pipeline.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Protocol

from models.document_intelligence import DocumentIntelligenceReport
from models.field_comparison import FieldComparison
from models.image_validation import ImageValidationReport


class ImageValidationProvider(ABC):
    """Validates the quality of an uploaded image before OCR.

    Phase 2.1 covers image-quality checks only (exist, format, resolution,
    blur, brightness/exposure, contrast, noise, rotation). Document detection
    (card presence, single-card, cropping) is Phase 2.2.
    """

    name: str = "base"

    @abstractmethod
    async def validate(
        self, image: bytes, options: dict[str, Any] | None = None
    ) -> ImageValidationReport:
        """Validate the image and return a structured report."""
        raise NotImplementedError


class OcrProvider(ABC):
    """Extracts raw text from an ID-card image."""

    name: str = "base"

    @abstractmethod
    async def recognize(self, image: bytes, options: dict[str, Any] | None = None) -> str:
        """Return the raw recognized text from the image bytes."""
        raise NotImplementedError


class DocumentIntelligenceProvider(ABC):
    """Detects and reads a referee card image (Phase 2.2).

    Combines document detection and OCR into a single pipeline stage:

    - Detect whether a referee card exists.
    - Detect multiple cards.
    - Locate the card (bounding box).
    - Correct perspective.
    - Crop the card.
    - Automatically rotate the card.
    - Run OCR on the corrected card and return the raw text.

    The OCR output stays raw — no structured-field extraction is performed
    here. This is a temporary provider (OpenCV + EasyOCR) that can be replaced
    later by PaddleOCR, Google Vision, Azure Document Intelligence, AWS
    Textract, or our own trained model WITHOUT changing the pipeline or the
    website.
    """

    name: str = "base"

    @abstractmethod
    async def analyze(
        self, image: bytes, options: dict[str, Any] | None = None
    ) -> DocumentIntelligenceReport:
        """Detect, locate, correct and OCR the card; return a structured report."""
        raise NotImplementedError


class SemanticMatcherProvider(ABC):
    """Compares a user-entered value with a detected/card value semantically."""

    name: str = "base"

    @abstractmethod
    async def match(
        self,
        entered: str,
        detected: str,
        options: dict[str, Any] | None = None,
    ) -> float:
        """Return a similarity/confidence score in [0, 100]."""
        raise NotImplementedError


class NormalizerProvider(ABC):
    """Normalizes a field value (Arabic/English, whitespace, case, dates, OCR noise)."""

    name: str = "base"

    @abstractmethod
    async def normalize(
        self,
        value: str,
        field_name: str,
        options: dict[str, Any] | None = None,
    ) -> str:
        """Return the canonical normalized form of `value`."""
        raise NotImplementedError


class FieldExtractionProvider(ABC):
    """Extracts structured fields from raw OCR text (Phase 2.3).

    The provider turns the raw OCR output of a document-intelligence stage into
    a mapping of canonical field names to raw extracted values. It is kept
    provider-based so a rule-based extractor can later be swapped for an NER /
    layout model (LayoutLM, PaddleOCR, etc.) without changing the pipeline.
    """

    name: str = "base"

    @abstractmethod
    async def extract(
        self, raw_text: str, options: dict[str, Any] | None = None
    ) -> dict[str, str]:
        """Return {field_name: raw_value} for each recognized field.

        Supported field names are the canonical `FieldName` values. Values are
        the raw (un-normalized) extracted strings; missing fields are omitted.
        """
        raise NotImplementedError


class VerificationMatcherProvider(ABC):
    """Compares entered vs detected card values (Phase 2.3–2.5).

    Produces a per-field `FieldComparison` (matched, similarity, confidence,
    notes) for a single field. The similarity method is pluggable so a string
    ratio can later be replaced with an AI semantic embedding matcher behind
    the same interface.
    """

    name: str = "base"

    @abstractmethod
    async def compare(
        self,
        entered: str,
        detected: str,
        field_name: str,
        options: dict[str, Any] | None = None,
    ) -> FieldComparison:
        """Compare one entered value against the detected value."""
        raise NotImplementedError


class ModelProvider(Protocol):
    """Generic model-loading capability for future AI backends.

    A ModelProvider wraps a real model (PyTorch, TensorFlow, ONNX, HuggingFace)
    and exposes it to the engine through a uniform interface. Concrete providers
    are implemented later; this protocol documents the contract.
    """

    name: str

    def load(self, model_path: str) -> Any:
        """Load a model artifact and return a runnable handle."""
        ...

    async def predict(self, model: Any, input: Any) -> Any:
        """Run inference and return the model output."""
        ...


class ProviderRegistry:
    """Registry that maps provider names to their factories.

    Used by the DI container to resolve the configured provider for each
    capability without hardcoding instance lifecycle in the app.
    """

    def __init__(self) -> None:
        self._factories: dict[str, dict[str, Any]] = {}

    def register(self, capability: str, name: str, factory: Any) -> None:
        self._factories.setdefault(capability, {})[name] = factory

    def create(self, capability: str, name: str) -> Any:
        try:
            factory = self._factories[capability][name]
        except KeyError:
            raise ValueError(
                f"Unknown provider '{name}' for capability '{capability}'"
            ) from None
        return factory() if callable(factory) else factory

    def available(self) -> dict[str, list[str]]:
        return {cap: list(factories) for cap, factories in self._factories.items()}
