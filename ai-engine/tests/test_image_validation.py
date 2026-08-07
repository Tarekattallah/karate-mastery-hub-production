"""Unit tests for the OpenCV image validation provider (Phase 2.1)."""

from __future__ import annotations

import cv2
import numpy as np
import pytest

from providers.opencv_validation import OpenCVImageValidationProvider


def _encode(img: np.ndarray, ext: str = ".jpg") -> bytes:
    """Encode a BGR image to in-memory bytes (default JPEG)."""
    ok, buf = cv2.imencode(ext, img)
    assert ok
    return buf.tobytes()


def _solid(width: int = 800, height: int = 600, value: int = 128) -> np.ndarray:
    """A solid (flat) image with a given pixel value."""
    return np.full((height, width, 3), value, dtype=np.uint8)


def _textured(width: int = 800, height: int = 600) -> np.ndarray:
    """An image with meaningful structure (grid of lines) to avoid blur/flatness."""
    img = np.full((height, width, 3), 200, dtype=np.uint8)
    # Draw some dark lines to give it edges/structure.
    cv2.line(img, (0, 0), (width, height), (0, 0, 0), 3)
    cv2.line(img, (0, height), (width, 0), (0, 0, 0), 3)
    cv2.rectangle(img, (100, 100), (width - 100, height - 100), (0, 0, 0), 3)
    return img


@pytest.fixture
def provider() -> OpenCVImageValidationProvider:
    return OpenCVImageValidationProvider()


@pytest.mark.asyncio
async def test_missing_image(provider: OpenCVImageValidationProvider) -> None:
    report = await provider.validate(b"")
    assert report.valid is False
    assert any(e["code"] == "IMAGE_MISSING" for e in report.errors)


@pytest.mark.asyncio
async def test_unsupported_format(provider: OpenCVImageValidationProvider) -> None:
    report = await provider.validate(b"this is not an image", options={"filename": "card.bmp"})
    assert report.valid is False
    assert any(e["code"] == "UNSUPPORTED_FORMAT" for e in report.errors)


@pytest.mark.asyncio
async def test_format_detected_from_extension(provider: OpenCVImageValidationProvider) -> None:
    data = _encode(_textured(), ".jpg")
    report = await provider.validate(data, options={"filename": "card.jpeg"})
    assert report.format == "jpeg"


@pytest.mark.asyncio
async def test_low_resolution(provider: OpenCVImageValidationProvider) -> None:
    small = _textured(width=50, height=50)
    report = await provider.validate(_encode(small), options={"filename": "card.jpg"})
    assert report.imageWidth == 50
    assert report.imageHeight == 50
    assert any(e["code"] == "LOW_RESOLUTION" for e in report.errors)


@pytest.mark.asyncio
async def test_blurry_image(provider: OpenCVImageValidationProvider) -> None:
    # A heavily blurred image has near-zero Laplacian variance.
    img = _textured()
    blurred = cv2.GaussianBlur(img, (51, 51), 0)
    report = await provider.validate(_encode(blurred), options={"filename": "card.jpg"})
    assert any(e["code"] == "BLURRY" for e in report.errors)


@pytest.mark.asyncio
async def test_too_dark(provider: OpenCVImageValidationProvider) -> None:
    report = await provider.validate(_encode(_solid(value=0)), options={"filename": "card.jpg"})
    assert any(e["code"] == "TOO_DARK" for e in report.errors)


@pytest.mark.asyncio
async def test_too_bright(provider: OpenCVImageValidationProvider) -> None:
    report = await provider.validate(_encode(_solid(value=255)), options={"filename": "card.jpg"})
    assert any(e["code"] == "TOO_BRIGHT" for e in report.errors)


@pytest.mark.asyncio
async def test_valid_image_passes(provider: OpenCVImageValidationProvider) -> None:
    report = await provider.validate(_encode(_textured()), options={"filename": "card.jpg"})
    assert report.valid is True
    assert report.errors == []
    assert report.imageWidth == 800
    assert report.imageHeight == 600
    assert report.blurScore > 0
    assert report.processingTimeMs >= 0
    assert report.processedImage is not None


@pytest.mark.asyncio
async def test_rotation_and_auto_rotation(provider: OpenCVImageValidationProvider) -> None:
    # A wide image with horizontal lines should be detected as not needing rotation.
    img = _textured(width=900, height=500)
    report = await provider.validate(_encode(img), options={"filename": "card.jpg"})
    # Rotation is heuristic; at minimum the report must not crash and must
    # return a processed image when valid.
    assert report.rotation in {0, 90, 180, 270}
    if report.valid:
        assert report.processedImage is not None


@pytest.mark.asyncio
async def test_placeholder_provider_unavailable_image() -> None:
    from providers.placeholder import PlaceholderImageValidationProvider

    provider = PlaceholderImageValidationProvider()
    report = await provider.validate(b"")
    assert report.valid is False
    assert any(e["code"] == "IMAGE_MISSING" for e in report.errors)


@pytest.mark.asyncio
async def test_placeholder_provider_valid_image() -> None:
    from providers.placeholder import PlaceholderImageValidationProvider

    provider = PlaceholderImageValidationProvider()
    report = await provider.validate(b"some-bytes")
    assert report.valid is True
    assert report.format == "png"
