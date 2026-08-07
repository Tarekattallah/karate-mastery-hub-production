"""OpenCV-based image validation provider (Phase 2.1).

Implements `ImageValidationProvider` using OpenCV. NO AI model — all checks are
classical computer-vision heuristics. This provider validates image *quality*
only:

- Image exists / decodes
- Supported format (jpg / jpeg / png / webp)
- Minimum resolution
- Blur detection (Laplacian variance)
- Brightness / exposure (mean luminance)
- Contrast (luminance standard deviation)
- Noise estimation
- Rotation detection + automatic rotation

Document detection (card presence, single-card, cropping) is Phase 2.2 and is
intentionally NOT implemented here.
"""

from __future__ import annotations

import time
from typing import Any

import cv2
import numpy as np

from models.image_validation import ImageValidationReport
from providers.base import ImageValidationProvider

# Supported input formats (lowercase, no dot).
_SUPPORTED_FORMATS = {"jpg", "jpeg", "png", "webp"}

# Default quality thresholds (mirrored in config/settings.py).
_DEFAULTS = {
    "min_width": 400,
    "min_height": 300,
    "min_blur": 60.0,          # Laplacian variance floor
    "max_blur": 5_000.0,       # sanity upper bound (reject anomalies)
    "min_brightness": 20.0,    # 0..255 too dark
    "max_brightness": 235.0,   # too bright / blown out
    "min_contrast": 10.0,      # std of luminance floor
    "max_noise": 0.60,         # 0..1
}


def _detect_format(filename: str | None, data: bytes) -> str:
    """Best-effort format detection from extension then magic bytes."""
    if filename:
        ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
        if ext in _SUPPORTED_FORMATS:
            return ext
    # Magic-byte sniffing.
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "webp"
    return ""


def _estimate_noise(gray: np.ndarray) -> float:
    """Estimate noise in [0,1] from the median of absolute Laplacian values."""
    lap = cv2.Laplacian(gray, cv2.CV_64F)
    median = float(np.median(np.abs(lap)))
    # Normalize to a 0..1 heuristic scale.
    return float(min(1.0, median / 40.0))


def _detect_rotation(gray: np.ndarray) -> int:
    """Estimate the rotation (0/90/180/270) from the dominant line angle.

    Uses Canny edges + Hough lines to find the dominant orientation. If the
    dominant angle is near +/-90 degrees, the image is sideways. Falls back to
    0 when no confident lines are found.
    """
    h, w = gray.shape
    edges = cv2.Canny(gray, 50, 150)
    lines = cv2.HoughLinesP(
        edges,
        rho=1,
        theta=np.pi / 180,
        threshold=60,
        minLineLength=max(20, int(min(h, w) * 0.15)),
        maxLineGap=10,
    )
    if lines is None or len(lines) == 0:
        return 0

    angles: list[float] = []
    abs_angles: list[float] = []
    for line in lines:
        # OpenCV <5 returns shape (N, 1, 4); OpenCV >=5 returns (N, 4).
        if len(line) == 1:
            pt = line[0]
        else:
            pt = line
        x1, y1, x2, y2 = int(pt[0]), int(pt[1]), int(pt[2]), int(pt[3])
        dx = x2 - x1
        dy = y2 - y1
        if dx == 0 and dy == 0:
            continue
        angle = float(np.degrees(np.arctan2(dy, dx))) % 180.0
        angles.append(angle)
        abs_angles.append(abs(angle - 90.0))

    # Majority vote on orientations near 0/90/180.
    near_horizontal = sum(1 for a in abs_angles if a < 25.0)
    near_vertical = sum(1 for a in abs_angles if a > 65.0)
    total = len(abs_angles)
    if total == 0:
        return 0

    # If most long lines are vertical, the image is rotated 90deg.
    if near_vertical / total > 0.6:
        return 90
    # If clearly horizontal, it's upright (0 or 180); pick 0.
    if near_horizontal / total > 0.6:
        return 0
    return 0


def _rotate_to_upright(img: np.ndarray, rotation: int) -> np.ndarray:
    """Rotate the image so it is upright (0/90/180/270)."""
    if rotation == 90:
        return cv2.rotate(img, cv2.ROTATE_90_COUNTERCLOCKWISE)
    if rotation == 180:
        return cv2.rotate(img, cv2.ROTATE_180)
    if rotation == 270:
        return cv2.rotate(img, cv2.ROTATE_90_CLOCKWISE)
    return img


def _encode_jpeg(img: np.ndarray) -> bytes:
    """Encode a BGR image to JPEG bytes (None-safe)."""
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    if not ok:
        return b""
    return buf.tobytes()


class OpenCVImageValidationProvider(ImageValidationProvider):
    """Validates image quality using OpenCV (no AI model)."""

    name = "opencv"

    def __init__(self, **thresholds: float) -> None:
        self._t = {**_DEFAULTS, **thresholds}

    async def validate(
        self, image: bytes, options: dict[str, Any] | None = None
    ) -> ImageValidationReport:
        """Run all image-quality checks and return a structured report."""
        opts = options or {}
        start = time.perf_counter()
        report = ImageValidationReport()
        filename = opts.get("filename")

        # 1. Image exists.
        if not image:
            report.add_error("IMAGE_MISSING", "No image bytes provided")
            report.processingTimeMs = _elapsed_ms(start)
            return report

        # 2. Supported format.
        fmt = _detect_format(filename, image)
        if not fmt:
            report.add_error(
                "UNSUPPORTED_FORMAT",
                "Unsupported image format (expected jpg, jpeg, png or webp)",
            )
            report.processingTimeMs = _elapsed_ms(start)
            return report
        report.format = fmt

        # 3. Decode.
        buf = np.frombuffer(image, dtype=np.uint8)
        img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if img is None:
            report.add_error("IMAGE_DECODE_FAILED", "Image could not be decoded")
            report.processingTimeMs = _elapsed_ms(start)
            return report

        h, w = img.shape[:2]
        report.imageWidth = w
        report.imageHeight = h

        # 4. Minimum resolution.
        if w < int(self._t["min_width"]) or h < int(self._t["min_height"]):
            report.add_error(
                "LOW_RESOLUTION",
                f"Image too small ({w}x{h}; minimum {int(self._t['min_width'])}x"
                f"{int(self._t['min_height'])})",
            )

        # 5. Quality metrics on grayscale.
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        brightness = float(np.mean(gray))
        contrast = float(np.std(gray))
        noise = _estimate_noise(gray)
        report.blurScore = round(blur, 2)
        report.brightness = round(brightness, 2)
        report.contrast = round(contrast, 2)
        report.noiseLevel = round(noise, 4)

        # 6. Blur detection.
        if blur < self._t["min_blur"]:
            report.add_error("BLURRY", f"Image is too blurry (score {blur:.1f})")
        elif blur > self._t["max_blur"]:
            report.add_warning("EXCESSIVE_SHARPNESS", "Unusually high sharpness (possible artifact)")

        # 7. Brightness / exposure.
        if brightness < self._t["min_brightness"]:
            report.add_error("TOO_DARK", f"Image is too dark (brightness {brightness:.1f})")
        elif brightness > self._t["max_brightness"]:
            report.add_error("TOO_BRIGHT", f"Image is too bright (brightness {brightness:.1f})")

        # 8. Contrast.
        if contrast < self._t["min_contrast"]:
            report.add_warning(
                "LOW_CONTRAST", f"Low contrast (std {contrast:.1f}); text may be hard to read"
            )

        # 9. Noise estimation.
        if noise > self._t["max_noise"]:
            report.add_warning("HIGH_NOISE", f"High noise level ({noise:.2f})")

        # 10. Rotation detection + automatic rotation.
        rotation = _detect_rotation(gray)
        report.rotation = rotation
        if rotation:
            report.add_warning(
                "ROTATED", f"Image is rotated {rotation} degrees; auto-rotating"
            )
            img = _rotate_to_upright(img, rotation)
        report.processedImage = _encode_jpeg(img)

        # Overall validity: no fatal errors.
        report.valid = len(report.errors) == 0
        report.processingTimeMs = _elapsed_ms(start)
        return report


def _elapsed_ms(start: float) -> int:
    return int((time.perf_counter() - start) * 1000)
