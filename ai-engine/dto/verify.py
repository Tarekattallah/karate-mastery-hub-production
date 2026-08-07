"""The core verification report contract.

This is the heart of the AI Engine API. `VerifyCardResponsePayload` is the
structured, machine-readable report returned to the website after the pipeline
runs. It is deliberately rich: per-field results, overall decision, confidence,
processing time, warnings and errors — so the website can render a precise
verification UI without any knowledge of how the engine works internally.
"""

from __future__ import annotations

from pydantic import BaseModel, Field

from dto.enums import Decision, FieldName


class FieldResult(BaseModel):
    """Result of comparing one referee-card field with the user's entry."""

    entered: str = Field(default="", description="The user-entered value (normalized)")
    detected: str = Field(default="", description="The value detected on the card (normalized)")
    matched: bool = Field(default=False, description="Whether entered and detected match")
    confidence: float = Field(
        default=0.0, ge=0.0, le=100.0, description="Per-field matching confidence (0-100)"
    )


class WarningMessage(BaseModel):
    """A non-fatal signal the engine wants to surface to the website."""

    code: str = Field(..., description="Stable machine-readable warning code")
    message: str = Field(..., description="Human-readable warning description")
    field: FieldName | None = Field(default=None, description="Optional related field")


class VerificationError(BaseModel):
    """A fatal error that prevented full verification."""

    code: str = Field(..., description="Stable machine-readable error code")
    message: str = Field(..., description="Human-readable error description")
    field: FieldName | None = Field(default=None, description="Optional related field")


class ImageValidationResult(BaseModel):
    """Quality metrics from the image validation stage (Phase 2.1)."""

    valid: bool = Field(..., description="Whether the image passed all quality checks")
    format: str = Field(default="", description="Detected image format (jpeg/png/webp)")
    rotation: int = Field(default=0, description="Detected rotation in degrees (0/90/180/270)")
    blurScore: float = Field(
        default=0.0, description="Sharpness score (Laplacian variance; higher = sharper)"
    )
    brightness: float = Field(
        default=0.0, ge=0.0, le=255.0, description="Mean luminance in [0, 255]"
    )
    contrast: float = Field(
        default=0.0, ge=0.0, description="Luminance standard deviation"
    )
    noiseLevel: float = Field(
        default=0.0, ge=0.0, le=1.0, description="Estimated noise level in [0, 1]"
    )
    imageWidth: int = Field(default=0, ge=0, description="Width of the decoded image")
    imageHeight: int = Field(default=0, ge=0, description="Height of the decoded image")


class BoundingBoxResult(BaseModel):
    """Axis-aligned bounding box of the detected document in pixels."""

    x: int = Field(default=0, ge=0, description="Top-left x coordinate")
    y: int = Field(default=0, ge=0, description="Top-left y coordinate")
    width: int = Field(default=0, ge=0, description="Box width")
    height: int = Field(default=0, ge=0, description="Box height")


class DocumentIntelligenceResult(BaseModel):
    """Result of the document intelligence stage (Phase 2.2).

    Combines document detection (card presence, multiple cards, bounding box,
    perspective correction, cropping, rotation) with raw OCR text extraction.
    """

    documentDetected: bool = Field(
        default=False, description="Whether a referee card was detected"
    )
    multipleDocuments: bool = Field(
        default=False, description="Whether more than one card/document was found"
    )
    boundingBox: BoundingBoxResult | None = Field(
        default=None, description="The located card's bounding box (or None)"
    )
    rotation: int = Field(
        default=0, description="Rotation applied to make the card upright (0/90/180/270)"
    )
    perspectiveCorrected: bool = Field(
        default=False, description="Whether a perspective transform was applied"
    )
    confidence: float = Field(
        default=0.0, ge=0.0, le=100.0, description="Detection/OCR confidence (0-100)"
    )
    rawOcrText: str = Field(default="", description="Raw OCR text (no structured extraction)")
    croppedImage: str | None = Field(
        default=None,
        description="The corrected, cropped, upright card as base64-encoded JPEG (or None)",
    )


class VerifyCardResponsePayload(BaseModel):
    """The structured verification report returned by POST /api/v1/verify-card."""

    overallDecision: Decision = Field(..., description="PASS | REVIEW | FAIL")
    overallConfidence: float = Field(
        ..., ge=0.0, le=100.0, description="Aggregate confidence across all fields (0-100)"
    )
    processingTimeMs: int = Field(
        ..., ge=0, description="End-to-end processing time in milliseconds"
    )
    validationPassed: bool = Field(
        default=True, description="Whether the image passed image validation"
    )
    processingStage: str = Field(
        default="", description="Which pipeline stage produced the final state"
    )
    imageValidation: ImageValidationResult | None = Field(
        default=None, description="Image quality metrics (Phase 2.1)"
    )
    documentIntelligence: DocumentIntelligenceResult | None = Field(
        default=None, description="Document detection + OCR result (Phase 2.2)"
    )
    fields: dict[FieldName, FieldResult] = Field(
        default_factory=dict, description="Per-field comparison results"
    )
    warnings: list[WarningMessage] = Field(default_factory=list)
    errors: list[VerificationError] = Field(default_factory=list)
