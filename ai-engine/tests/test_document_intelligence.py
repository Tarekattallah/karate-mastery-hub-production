"""Unit tests for the document intelligence provider (Phase 2.2).

These tests exercise the OpenCV + EasyOCR provider's detection, localization,
perspective correction, rotation, cropping and OCR stages. Heavy EasyOCR model
downloading is avoided by testing the CV helpers directly and the provider's
no-document error paths.
"""

from __future__ import annotations

from typing import Any

import cv2
import numpy as np
import pytest

from providers.opencv_document_intelligence import (
    EasyOCRDocumentIntelligenceProvider,
    _detect_rotation,
    _four_point_transform,
    _order_points,
)


def _encode(img: np.ndarray, ext: str = ".jpg") -> bytes:
    """Encode a BGR image to in-memory bytes (default JPEG)."""
    ok, buf = cv2.imencode(ext, img)
    assert ok
    return buf.tobytes()


def _empty_image(width: int = 800, height: int = 600) -> np.ndarray:
    """A flat (blank) image with no card-like contours."""
    return np.full((height, width, 3), 255, dtype=np.uint8)


def _card_image(width: int = 800, height: int = 600) -> np.ndarray:
    """A white image with a distinct card-like rectangle in the centre."""
    img = np.full((height, width, 3), 255, dtype=np.uint8)
    # Draw a large dark rectangle (the "card") occupying ~40% of the area.
    x, y, cw, ch = 150, 100, 500, 400
    cv2.rectangle(img, (x, y), (x + cw, y + ch), (0, 0, 0), 3)
    # Add some internal text-like structure so the card reads as "textured".
    cv2.putText(
        img,
        "REFEREE CARD",
        (x + 80, y + 120),
        cv2.FONT_HERSHEY_SIMPLEX,
        1.2,
        (0, 0, 0),
        2,
    )
    return img


@pytest.fixture
def provider() -> EasyOCRDocumentIntelligenceProvider:
    return EasyOCRDocumentIntelligenceProvider()


def test_order_points_orders_quad() -> None:
    pts = np.array([[10, 10], [100, 10], [100, 60], [10, 60]], dtype="float32")
    ordered = _order_points(pts)
    # top-left, top-right, bottom-right, bottom-left
    assert ordered[0].tolist() == [10, 10]
    assert ordered[1].tolist() == [100, 10]
    assert ordered[2].tolist() == [100, 60]
    assert ordered[3].tolist() == [10, 60]


def test_four_point_transform_preserves_quad() -> None:
    img = _card_image()
    pts = np.array([[150, 100], [650, 100], [650, 500], [150, 500]], dtype="float32")
    warped = _four_point_transform(img, pts)
    assert warped.shape[0] > 0
    assert warped.shape[1] > 0


def test_detect_rotation_returns_valid_angle() -> None:
    gray = cv2.cvtColor(_card_image(), cv2.COLOR_BGR2GRAY)
    rotation = _detect_rotation(gray)
    assert rotation in {0, 90, 180, 270}


@pytest.mark.asyncio
async def test_missing_image(provider: EasyOCRDocumentIntelligenceProvider) -> None:
    report = await provider.analyze(b"")
    assert report.documentDetected is False
    assert any(e["code"] == "IMAGE_DECODE_FAILED" for e in report.errors)


@pytest.mark.asyncio
async def test_undecodable_image(provider: EasyOCRDocumentIntelligenceProvider) -> None:
    report = await provider.analyze(b"this is definitely not an image")
    assert report.documentDetected is False
    assert any(e["code"] == "IMAGE_DECODE_FAILED" for e in report.errors)


@pytest.mark.asyncio
async def test_blank_image_no_card(provider: EasyOCRDocumentIntelligenceProvider) -> None:
    report = await provider.analyze(_encode(_empty_image()))
    # A blank image should not report a detected card.
    assert report.documentDetected is False
    assert report.processingTimeMs >= 0


@pytest.mark.asyncio
async def test_card_image_detects_region(
    provider: EasyOCRDocumentIntelligenceProvider, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Mock the EasyOCR reader so no model is downloaded during tests.
    class FakeReader:
        def readtext(self, img: np.ndarray) -> list[tuple[Any, str, float]]:
            return [([[0, 0], [10, 0], [10, 10], [0, 10]], "REFEREE CARD", 0.95)]

    monkeypatch.setattr(provider, "_get_reader", lambda: FakeReader())
    report = await provider.analyze(_encode(_card_image()))
    # The CV detection stage should locate a card-like region.
    assert report.processingTimeMs >= 0
    assert report.documentDetected is True
    assert report.boundingBox is not None
    assert report.boundingBox.width > 0
    assert report.boundingBox.height > 0
    assert report.rawOcrText == "REFEREE CARD"
    assert report.confidence > 0


@pytest.mark.asyncio
async def test_placeholder_provider() -> None:
    from providers.placeholder import PlaceholderDocumentIntelligenceProvider

    p = PlaceholderDocumentIntelligenceProvider()
    report = await p.analyze(b"")
    assert report.documentDetected is False
    assert any(e["code"] == "IMAGE_MISSING" for e in report.errors)

    report2 = await p.analyze(b"some-data")
    assert report2.documentDetected is False
    assert report2.errors == []


def test_provider_name() -> None:
    assert EasyOCRDocumentIntelligenceProvider().name == "easyocr"
    from providers.placeholder import PlaceholderDocumentIntelligenceProvider

    assert PlaceholderDocumentIntelligenceProvider().name == "placeholder"
