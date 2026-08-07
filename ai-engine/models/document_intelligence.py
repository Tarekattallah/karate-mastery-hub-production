"""Domain model for the document intelligence stage (Phase 2.2).

This model is produced by a `DocumentIntelligenceProvider` and consumed by the
pipeline. It is an internal, engine-facing object (NOT a wire DTO). The
presenter maps it into the public API contract.

Document intelligence combines document detection and OCR:

- Detect whether a referee card exists.
- Detect multiple cards.
- Locate the card (bounding box).
- Correct perspective.
- Crop the card.
- Automatically rotate the card.
- Run OCR on the corrected card and return the raw text.

The OCR output stays raw — no structured-field extraction is performed here.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class BoundingBox:
    """Axis-aligned bounding box of the detected document in pixels.

    Coordinates are relative to the original (pre-crop) image: (x, y) is the
    top-left corner, width/height describe the box extent.
    """

    x: int = 0
    y: int = 0
    width: int = 0
    height: int = 0

    def to_dict(self) -> dict[str, int]:
        return {
            "x": self.x,
            "y": self.y,
            "width": self.width,
            "height": self.height,
        }


@dataclass
class DocumentIntelligenceReport:
    """Structured result of detecting + reading a referee card.

    Attributes:
        documentDetected: Whether a referee card was detected in the image.
        multipleDocuments: Whether more than one card/document was found.
        boundingBox: The located card's bounding box (or None if not detected).
        rotation: The rotation applied to make the card upright, in degrees
            (0, 90, 180, 270).
        perspectiveCorrected: Whether a perspective transform was applied.
        croppedImage: The corrected, cropped, upright card encoded as JPEG
            bytes, or None if the card could not be produced.
        rawOcrText: The raw OCR text extracted from the corrected card.
        confidence: Overall confidence of the detection/OCR in [0, 100].
        warnings: Non-fatal signals.
        errors: Fatal errors that prevented fully reading the card.
        processingTimeMs: Time spent running the stage, in milliseconds.
    """

    documentDetected: bool = False
    multipleDocuments: bool = False
    boundingBox: BoundingBox | None = None
    rotation: int = 0
    perspectiveCorrected: bool = False
    croppedImage: bytes | None = None
    rawOcrText: str = ""
    confidence: float = 0.0
    warnings: list[dict[str, Any]] = field(default_factory=list)
    errors: list[dict[str, Any]] = field(default_factory=list)
    processingTimeMs: int = 0

    def add_warning(self, code: str, message: str) -> None:
        self.warnings.append({"code": code, "message": message})

    def add_error(self, code: str, message: str) -> None:
        self.errors.append({"code": code, "message": message})
