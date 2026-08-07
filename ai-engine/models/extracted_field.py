"""Domain model for a single extracted field with provenance metadata."""

from __future__ import annotations

from enum import StrEnum


class FieldSource(StrEnum):
    """Where an extracted field value originated."""

    OCR = "ocr"  # Raw OCR text
    DOCUMENT = "document"  # Document-understanding (layout/region) model
    NORMALIZED = "normalized"  # Post-normalization value
    USER = "user"  # User-entered value (registrationData)
    UNKNOWN = "unknown"


class ExtractedField:
    """A field value together with its quality and provenance.

    `raw_value` is what the machine read; `normalized_value` is the canonical
    form produced by the normalizer. Confidence is 0-100.
    """

    __slots__ = (
        "name",
        "raw_value",
        "normalized_value",
        "confidence",
        "source",
    )

    def __init__(
        self,
        name: str,
        raw_value: str = "",
        normalized_value: str = "",
        confidence: float = 0.0,
        source: FieldSource = FieldSource.UNKNOWN,
    ) -> None:
        self.name = name
        self.raw_value = raw_value
        self.normalized_value = normalized_value
        self.confidence = confidence
        self.source = source
