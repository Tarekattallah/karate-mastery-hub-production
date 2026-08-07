"""Domain model for the image validation stage (Phase 2.1).

This model is produced by an `ImageValidationProvider` and consumed by the
pipeline. It is an internal, engine-facing object (NOT a wire DTO). The
presenter maps it into the public API contract.

Phase 2.1 scope is *image quality* only. Document detection (card presence,
single-card detection, cropping) is Phase 2.2.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class ImageValidationReport:
    """Structured result of validating an uploaded image's quality.

    Attributes:
        valid: Whether the image passed all validation checks.
        format: The detected image format (e.g. "jpeg", "png", "webp").
        rotation: Detected rotation in degrees (0, 90, 180, 270).
        blurScore: Sharpness score (0 = static, higher = sharper). Laplacian
            variance of the grayscale image.
        brightness: Mean luminance in [0, 255] (0 = black, 255 = white).
        contrast: Standard deviation of luminance in [0, ~127.5].
        noiseLevel: Estimated noise level in [0, 1] (higher = noisier).
        imageWidth: Width of the decoded image in pixels.
        imageHeight: Height of the decoded image in pixels.
        processedImage: The corrected image (rotated) encoded as JPEG bytes,
            or None when the image could not be decoded.
        warnings: Non-fatal validation signals.
        errors: Fatal validation errors that cause the pipeline to stop.
        processingTimeMs: Time spent running validation, in milliseconds.
    """

    valid: bool = False
    format: str = ""
    rotation: int = 0
    blurScore: float = 0.0
    brightness: float = 0.0
    contrast: float = 0.0
    noiseLevel: float = 0.0
    imageWidth: int = 0
    imageHeight: int = 0
    processedImage: bytes | None = None
    warnings: list[dict[str, Any]] = field(default_factory=list)
    errors: list[dict[str, Any]] = field(default_factory=list)
    processingTimeMs: int = 0

    def add_warning(self, code: str, message: str) -> None:
        self.warnings.append({"code": code, "message": message})

    def add_error(self, code: str, message: str) -> None:
        self.errors.append({"code": code, "message": message})
