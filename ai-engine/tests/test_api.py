"""API contract tests for the AI Verification Engine."""

from __future__ import annotations

import json

from fastapi.testclient import TestClient


def _valid_headers(api_key: str) -> dict[str, str]:
    return {"X-API-Key": api_key}


def test_health_returns_ok(client: TestClient) -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["service"] == "karate-ai-engine"
    assert "providers" in body
    # Phase 2.2: the document-intelligence provider must be surfaced in health.
    assert "document_intelligence" in body["providers"]


def test_root_health_returns_ok(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["service"] == "karate-ai-engine"
    assert "providers" in body


def test_root_ready_returns_ok(client: TestClient) -> None:
    resp = client.get("/ready")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["service"] == "karate-ai-engine"
    assert "providers" in body


def test_verify_card_requires_api_key(client: TestClient) -> None:
    resp = client.post("/api/v1/verify-card")
    assert resp.status_code == 401


def test_verify_card_accepts_valid_request(client: TestClient, api_key: str) -> None:
    payload = {
        "image": ("card.png", b"\x89PNG\r\n\x1a\nfake-image-bytes", "image/png"),
        "registrationData": (
            None,
            json.dumps(
                {
                    "fullName": "Ahmed",
                    "fileNumber": "12345",
                    "belt": "2 Dan",
                }
            ),
            "application/json",
        ),
    }
    resp = client.post("/api/v1/verify-card", files=payload, headers=_valid_headers(api_key))
    assert resp.status_code == 200, resp.text


def test_verify_card_returns_report_schema(client: TestClient, api_key: str) -> None:
    payload = {
        "image": ("card.jpg", b"fake-jpeg-bytes", "image/jpeg"),
        "registrationData": (
            None,
            json.dumps({"fullName": "Ahmed", "fileNumber": "12345"}),
            "application/json",
        ),
    }
    resp = client.post("/api/v1/verify-card", files=payload, headers=_valid_headers(api_key))
    assert resp.status_code == 200
    body = resp.json()
    assert body["overallDecision"] in {"PASS", "REVIEW", "FAIL"}
    assert 0.0 <= body["overallConfidence"] <= 100.0
    assert body["processingTimeMs"] >= 0
    assert isinstance(body["fields"], dict)
    assert isinstance(body["warnings"], list)
    assert isinstance(body["errors"], list)
    # Phase 2.2: the document-intelligence result is part of the report schema.
    assert "documentIntelligence" in body
    di = body["documentIntelligence"]
    # For an invalid image, the pipeline short-circuits before document
    # understanding, so the field may be null. When present, it must expose
    # the full schema.
    if di is not None:
        assert "documentDetected" in di
        assert "multipleDocuments" in di
        assert "boundingBox" in di
        assert "rotation" in di
        assert "perspectiveCorrected" in di
        assert "rawOcrText" in di
        assert "confidence" in di


def test_verify_card_rejects_bad_json(client: TestClient, api_key: str) -> None:
    payload = {
        "image": ("card.jpg", b"fake-jpeg-bytes", "image/jpeg"),
        "registrationData": (None, "not-json", "application/json"),
    }
    resp = client.post("/api/v1/verify-card", files=payload, headers=_valid_headers(api_key))
    assert resp.status_code == 422


def test_verify_card_rejects_empty_image(client: TestClient, api_key: str) -> None:
    payload = {
        "image": ("card.jpg", b"", "image/jpeg"),
        "registrationData": (None, json.dumps({"fullName": "Ahmed"}), "application/json"),
    }
    resp = client.post("/api/v1/verify-card", files=payload, headers=_valid_headers(api_key))
    assert resp.status_code == 400


def test_verify_card_invalid_image_fails_validation(client: TestClient, api_key: str) -> None:
    """A non-image payload must fail image validation and stop the pipeline."""
    payload = {
        "image": ("card.jpg", b"not a real image", "image/jpeg"),
        "registrationData": (
            None,
            json.dumps({"fullName": "Ahmed", "fileNumber": "12345"}),
            "application/json",
        ),
    }
    resp = client.post("/api/v1/verify-card", files=payload, headers=_valid_headers(api_key))
    # The engine reports only — it never rejects via HTTP on validation failure.
    assert resp.status_code == 200
    body = resp.json()
    assert body["validationPassed"] is False
    assert body["validationPassed"] == body["imageValidation"]["valid"]
    assert body["processingStage"] == "image_validation"
    assert body["overallDecision"] == "FAIL"
    assert isinstance(body["errors"], list)
    assert len(body["errors"]) > 0


def test_verify_card_unsupported_format_fails_validation(
    client: TestClient, api_key: str
) -> None:
    payload = {
        "image": ("card.bmp", b"BMfake-bmp-bytes", "image/bmp"),
        "registrationData": (
            None,
            json.dumps({"fullName": "Ahmed"}),
            "application/json",
        ),
    }
    resp = client.post("/api/v1/verify-card", files=payload, headers=_valid_headers(api_key))
    assert resp.status_code == 200
    body = resp.json()
    assert body["validationPassed"] is False
    assert body["processingStage"] == "image_validation"
    assert body["overallDecision"] == "FAIL"
    codes = {e["code"] for e in body["errors"]}
    assert "UNSUPPORTED_FORMAT" in codes or "IMAGE_DECODE_FAILED" in codes
