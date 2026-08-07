"""OpenCV + EasyOCR document intelligence provider (Phase 2.2).

Implements `DocumentIntelligenceProvider` using OpenCV (for detection,
localization, perspective correction, rotation and cropping) and EasyOCR (for
raw OCR text extraction). NO custom AI model — this is a temporary provider
that combines well-tested classical CV heuristics with a pre-trained OCR engine.

The provider:

- Detects whether a referee card exists.
- Detects multiple cards.
- Locates the card (bounding box).
- Corrects perspective.
- Crops the card.
- Automatically rotates the card.
- Runs EasyOCR on the corrected card.
- Returns the raw OCR text plus confidence, warnings and errors.

The OCR output is raw — no structured-field extraction is performed here.
This provider can be replaced later by PaddleOCR, Google Vision, Azure Document
Intelligence, AWS Textract or our own trained model behind the same interface.
"""

from __future__ import annotations

import time
from typing import Any

import cv2
import numpy as np

from models.document_intelligence import BoundingBox, DocumentIntelligenceReport
from providers.base import DocumentIntelligenceProvider

# Default detection thresholds (tunable via constructor kwargs).
_DEFAULTS = {
    "min_card_area_ratio": 0.05,   # card must cover at least 5% of the image
    "max_card_area_ratio": 0.98,   # card must cover at most 98% of the image
    "min_card_aspect_ratio": 0.20, # card must not be too thin (width/height)
    "max_card_aspect_ratio": 6.0,  # card must not be exceptionally wide
    "min_contour_area": 2000,      # ignore tiny contours (noise)
    "crop_margin_ratio": 0.02,     # small padding around the detected card
    "language": None,              # default EasyOCR languages (['en', 'ar'])
}


def _decode_image(image: bytes) -> np.ndarray | None:
    """Decode raw image bytes into a BGR numpy array (None-safe).

    OpenCV 5.0 raises on an empty buffer; guard against it explicitly so the
    provider returns a structured error instead of crashing.
    """
    if not image:
        return None
    buf = np.frombuffer(image, dtype=np.uint8)
    return cv2.imdecode(buf, cv2.IMREAD_COLOR)


def _encode_jpeg(img: np.ndarray) -> bytes:
    """Encode a BGR image to JPEG bytes (None-safe)."""
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    if not ok:
        return b""
    return buf.tobytes()


def _largest_contours(mask: np.ndarray, max_count: int, min_area: int) -> list[np.ndarray]:
    """Return the largest contours from a mask, ordered by area descending."""
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    valid = [c for c in contours if cv2.contourArea(c) >= min_area]
    valid.sort(key=cv2.contourArea, reverse=True)
    return valid[:max_count]


def _order_points(pts: np.ndarray) -> np.ndarray:
    """Order a quad's 4 points into (top-left, top-right, bottom-right, bottom-left)."""
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)]  # top-left
    rect[2] = pts[np.argmax(s)]  # bottom-right
    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)]  # top-right
    rect[3] = pts[np.argmax(diff)]  # bottom-left
    return rect


def _four_point_transform(img: np.ndarray, pts: np.ndarray) -> np.ndarray:
    """Apply a perspective transform to the quad defined by `pts` (4 points)."""
    rect = _order_points(pts)
    (tl, tr, br, bl) = rect
    width_a = np.linalg.norm(br - bl)
    width_b = np.linalg.norm(tr - tl)
    max_width = int(max(width_a, width_b))
    height_a = np.linalg.norm(tr - br)
    height_b = np.linalg.norm(tl - bl)
    max_height = int(max(height_a, height_b))

    dst = np.array(
        [
            [0, 0],
            [max_width - 1, 0],
            [max_width - 1, max_height - 1],
            [0, max_height - 1],
        ],
        dtype="float32",
    )
    matrix = cv2.getPerspectiveTransform(rect, dst)
    return cv2.warpPerspective(img, matrix, (max_width, max_height))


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

    abs_angles: list[float] = []
    for line in lines:
        # OpenCV <5 returns shape (N, 1, 4); OpenCV >=5 returns (N, 4).
        pt = line[0] if len(line) == 1 else line
        x1, y1, x2, y2 = int(pt[0]), int(pt[1]), int(pt[2]), int(pt[3])
        dx = x2 - x1
        dy = y2 - y1
        if dx == 0 and dy == 0:
            continue
        angle = float(np.degrees(np.arctan2(dy, dx))) % 180.0
        abs_angles.append(abs(angle - 90.0))

    if not abs_angles:
        return 0
    near_vertical = sum(1 for a in abs_angles if a > 65.0)
    total = len(abs_angles)
    if near_vertical / total > 0.6:
        return 90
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


class EasyOCRDocumentIntelligenceProvider(DocumentIntelligenceProvider):
    """Detects, locates, corrects and OCRs a referee card (OpenCV + EasyOCR)."""

    name = "easyocr"

    def __init__(self, **kwargs: Any) -> None:
        self._t = {**_DEFAULTS, **kwargs}
        self._reader: Any = None

    def _get_reader(self) -> Any:
        """Lazily create the EasyOCR reader (cached across calls)."""
        if self._reader is None:
            import easyocr  # deferred import: heavy (torch) — only on first use

            languages = self._t["language"] or ["en", "ar"]
            self._reader = easyocr.Reader(languages, gpu=False)
        return self._reader

    async def analyze(
        self, image: bytes, options: dict[str, Any] | None = None
    ) -> DocumentIntelligenceReport:
        """Run the full document-intelligence pipeline and return a report."""
        start = time.perf_counter()
        report = DocumentIntelligenceReport()

        # 1. Decode the image.
        img = _decode_image(image)
        if img is None:
            report.add_error("IMAGE_DECODE_FAILED", "Image could not be decoded")
            report.processingTimeMs = _elapsed_ms(start)
            return report

        h, w = img.shape[:2]

        # 2. Detect candidate card regions via edge + contour analysis.
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        edges = cv2.Canny(blurred, 50, 150)
        # Dilate to close gaps between card edges.
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (9, 9))
        dilated = cv2.dilate(edges, kernel, iterations=2)

        candidates = _largest_contours(
            dilated, max_count=3, min_area=int(self._t["min_contour_area"])
        )
        if not candidates:
            report.add_warning("NO_CARD_FOUND", "No card-like contour detected in image")
            report.processingTimeMs = _elapsed_ms(start)
            return report

        # 3. Select the best card candidate (largest contour that fits the ratio).
        best: tuple[np.ndarray, float, float] | None = None
        best_area_ratio = 0.0
        for contour in candidates:
            area = cv2.contourArea(contour)
            area_ratio = area / max(1, float(w * h))
            if area_ratio < self._t["min_card_area_ratio"]:
                continue
            if area_ratio > self._t["max_card_area_ratio"]:
                continue
            x, y, cw, ch = cv2.boundingRect(contour)
            if cw == 0 or ch == 0:
                continue
            aspect = cw / ch
            if aspect < self._t["min_card_aspect_ratio"] or aspect > self._t["max_card_aspect_ratio"]:
                continue
            if area_ratio > best_area_ratio:
                best_area_ratio = area_ratio
                best = (contour, area_ratio, aspect)

        # 4. Detect multiple cards.
        qualifying = [
            c
            for c in candidates
            if cv2.contourArea(c) / max(1, float(w * h)) >= self._t["min_card_area_ratio"]
        ]
        report.multipleDocuments = len(qualifying) > 1
        if report.multipleDocuments:
            report.add_warning(
                "MULTIPLE_CARDS",
                f"Detected {len(qualifying)} card-like regions; using the largest one",
            )

        if best is None:
            report.add_error(
                "NO_CARD_FOUND", "No card-like region matched the expected size/aspect"
            )
            report.processingTimeMs = _elapsed_ms(start)
            return report

        contour, area_ratio, _ = best
        report.documentDetected = True

        # 5. Compute the bounding box (axis-aligned) of the detected card.
        x, y, cw, ch = cv2.boundingRect(contour)
        report.boundingBox = BoundingBox(x=x, y=y, width=cw, height=ch)
        report.confidence = round(min(100.0, area_ratio * 100.0), 2)

        # 6. Perspective-correct the card quad.
        card = contour
        approx = cv2.approxPolyDP(card, 0.02 * cv2.arcLength(card, True), True)
        if len(approx) == 4:
            corrected = _four_point_transform(img, approx.reshape(4, 2))
            report.perspectiveCorrected = True
        else:
            # Fall back to a straight crop of the axis-aligned bounding box.
            corrected = img[y : y + ch, x : x + cw]

        # 7. Automatic rotation.
        corrected_gray = cv2.cvtColor(corrected, cv2.COLOR_BGR2GRAY)
        rotation = _detect_rotation(corrected_gray)
        report.rotation = rotation
        if rotation:
            report.add_warning("ROTATED", f"Card rotated {rotation} degrees; rotating upright")
            corrected = _rotate_to_upright(corrected, rotation)

        # 8. Crop the card (with a small margin).
        margin = int(self._t["crop_margin_ratio"] * min(corrected.shape[0], corrected.shape[1]))
        if margin > 0 and corrected.shape[0] > 2 * margin and corrected.shape[1] > 2 * margin:
            corrected = corrected[margin : corrected.shape[0] - margin, margin : corrected.shape[1] - margin]
        report.croppedImage = _encode_jpeg(corrected)

        # 9. Run EasyOCR on the corrected card.
        try:
            reader = self._get_reader()
            result = reader.readtext(corrected)
            lines: list[str] = []
            total_conf = 0.0
            count = 0
            for item in result:
                # item = (bbox, text, confidence)
                text = str(item[1])
                conf = float(item[2])
                lines.append(text)
                total_conf += conf
                count += 1
            report.rawOcrText = "\n".join(lines)
            ocr_conf = (total_conf / count) * 100.0 if count else 0.0
            report.confidence = round(min(100.0, (report.confidence + ocr_conf) / 2.0), 2)
            if count == 0:
                report.add_warning("NO_TEXT_FOUND", "OCR found no text on the card")
        except Exception as exc:  # noqa: BLE001
            report.add_error("OCR_FAILED", f"OCR failed: {type(exc).__name__}: {exc}")

        report.processingTimeMs = _elapsed_ms(start)
        return report


def _elapsed_ms(start: float) -> int:
    return int((time.perf_counter() - start) * 1000)
