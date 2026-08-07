"""Read-only smoke test for the Karate AI Verification Engine (Phase 1).

Verifies the architecture is healthy and ready for Phase 2 WITHOUT mocking the
application, the DI container, or the configuration. Uses the real FastAPI app
(built through `app.factory.create_app`) and the real DI container
(`app.container.Container`) with real validated settings.

Run from the ai-engine directory:
    python smoke_test.py

Exit code 0 if all checks pass, 1 otherwise.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import time

# Ensure a valid, non-default API key is available before importing the app.
os.environ.setdefault("AI_API_KEY", "smoke-test-api-key")

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.container import Container  # noqa: E402
from app.factory import create_app  # noqa: E402
from config.settings import Settings  # noqa: E402

START = time.perf_counter()


def _provider_checks(container: Container) -> list[tuple[str, bool, str]]:
    """Invoke every placeholder provider's methods and assert no exceptions."""
    results: list[tuple[str, bool, str]] = []

    async def run() -> list[tuple[str, bool, str]]:
        out: list[tuple[str, bool, str]] = []

        # OcrProvider.recognize
        try:
            text = await container.ocr_provider.recognize(b"fake-image")
            out.append(
                ("OcrProvider.recognize", text == "", "no exception, returns ''")
            )
        except Exception as exc:  # noqa: BLE001
            out.append(("OcrProvider.recognize", False, f"raised {type(exc).__name__}"))

        # DocumentIntelligenceProvider.analyze (empty image -> no crash)
        try:
            report = await container.document_intelligence_provider.analyze(b"")
            out.append(
                (
                    "DocumentIntelligenceProvider.analyze",
                    report is not None and report.documentDetected is False,
                    "no exception, returns report",
                )
            )
        except Exception as exc:  # noqa: BLE001
            out.append(
                (
                    "DocumentIntelligenceProvider.analyze",
                    False,
                    f"raised {type(exc).__name__}",
                )
            )

        # SemanticMatcherProvider.match
        try:
            score = await container.semantic_matcher.match("a", "b")
            out.append(
                (
                    "SemanticMatcherProvider.match",
                    score == 0.0,
                    "no exception, returns 0.0",
                )
            )
        except Exception as exc:  # noqa: BLE001
            out.append(
                ("SemanticMatcherProvider.match", False, f"raised {type(exc).__name__}")
            )

        # NormalizerProvider.normalize
        try:
            value = await container.normalizer.normalize("Ahmed", "fullName")
            out.append(
                (
                    "NormalizerProvider.normalize",
                    value == "Ahmed",
                    "no exception, returns identity",
                )
            )
        except Exception as exc:  # noqa: BLE001
            out.append(
                ("NormalizerProvider.normalize", False, f"raised {type(exc).__name__}")
            )

        # PlaceholderModelProvider.load
        try:
            model = container.model_provider.load("some/path")
            out.append(
                ("ModelProvider.load", model is None, "no exception, returns None")
            )
        except Exception as exc:  # noqa: BLE001
            out.append(
                ("ModelProvider.load", False, f"raised {type(exc).__name__}")
            )

        # PlaceholderModelProvider.predict
        try:
            prediction = await container.model_provider.predict(None, None)
            out.append(
                (
                    "ModelProvider.predict",
                    prediction is None,
                    "no exception, returns None",
                )
            )
        except Exception as exc:  # noqa: BLE001
            out.append(
                ("ModelProvider.predict", False, f"raised {type(exc).__name__}")
            )

        return out

    # Run the async provider checks.
    try:
        results = asyncio.run(run())
    except Exception as exc:  # noqa: BLE001
        results = [("provider checks", False, f"runner raised {type(exc).__name__}")]

    return results


def _di_checks(container: Container) -> list[tuple[str, bool, str]]:
    """Verify every service/dependency resolves through the container."""
    checks: list[tuple[str, bool, str]] = []
    required = [
        ("image_validation_provider", container.image_validation_provider),
        ("document_intelligence_provider", container.document_intelligence_provider),
        ("ocr_provider", container.ocr_provider),
        ("semantic_matcher", container.semantic_matcher),
        ("normalizer", container.normalizer),
        ("model_provider", container.model_provider),
        ("pipeline", container.pipeline),
        ("presenter", container.presenter),
        ("confidence_service", container.confidence_service),
        ("decision_service", container.decision_service),
        ("verification_service", container.verification_service),
        ("settings", container.settings),
    ]
    for name, obj in required:
        checks.append((f"DI resolves {name}", obj is not None, "resolved"))

    # Pipeline steps are present and in the correct order (validation first).
    expected = [
        "image_validation",
        "image_preprocessing",
        "document_understanding",
        "field_extraction",
        "field_normalization",
        "semantic_matching",
        "confidence_calculation",
        "decision_generation",
    ]
    steps = container.pipeline.step_names
    checks.append(
        (
            "DI pipeline has 8 steps in order (validation first)",
            steps == expected,
            f"got {steps}",
        )
    )
    return checks


def _endpoint_checks(client: TestClient, api_key: str) -> list[tuple[str, bool, str]]:
    """Verify the HTTP endpoints and auth middleware."""
    checks: list[tuple[str, bool, str]] = []

    # GET /health (no auth)
    r = client.get("/health")
    checks.append(("GET /health returns 200", r.status_code == 200, f"status={r.status_code}"))
    if r.status_code == 200:
        body = r.json()
        checks.append(
            ("GET /health body ok", body.get("status") == "ok", f"status={body.get('status')}")
        )
        checks.append(
            ("GET /health has providers", "providers" in body, "providers present")
        )

    # GET /ready (no auth)
    r = client.get("/ready")
    checks.append(("GET /ready returns 200", r.status_code == 200, f"status={r.status_code}"))
    if r.status_code == 200:
        body = r.json()
        checks.append(
            ("GET /ready body ok", body.get("status") == "ok", f"status={body.get('status')}")
        )
        checks.append(
            ("GET /ready has providers", "providers" in body, "providers present")
        )

    # GET /api/v1/health (no auth)
    r = client.get("/api/v1/health")
    checks.append(
        ("GET /api/v1/health returns 200", r.status_code == 200, f"status={r.status_code}")
    )

    # POST /api/v1/verify-card without API key -> 401
    r = client.post("/api/v1/verify-card")
    checks.append(
        (
            "verify-card without key -> 401",
            r.status_code == 401,
            f"status={r.status_code}",
        )
    )

    # POST /api/v1/verify-card with valid multipart -> 200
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
    r = client.post(
        "/api/v1/verify-card",
        files=payload,
        headers={"X-API-Key": api_key},
    )
    checks.append(
        (
            "verify-card accepts multipart -> 200",
            r.status_code == 200,
            f"status={r.status_code}",
        )
    )
    if r.status_code == 200:
        body = r.json()
        checks.append(
            (
                "verify-card report schema",
                body.get("overallDecision") in {"PASS", "REVIEW", "FAIL"}
                and 0.0 <= body.get("overallConfidence", -1) <= 100.0
                and body.get("processingTimeMs", -1) >= 0
                and isinstance(body.get("fields"), dict)
                and isinstance(body.get("warnings"), list)
                and isinstance(body.get("errors"), list),
                "report schema valid",
            )
        )

    # POST /api/v1/verify-card with bad JSON -> 422
    r = client.post(
        "/api/v1/verify-card",
        files={
            "image": ("card.jpg", b"fake-image", "image/jpeg"),
            "registrationData": (None, "not-json", "application/json"),
        },
        headers={"X-API-Key": api_key},
    )
    checks.append(
        (
            "verify-card bad JSON -> 422",
            r.status_code == 422,
            f"status={r.status_code}",
        )
    )

    return checks


def _openapi_checks(app: FastAPI, client: TestClient) -> list[tuple[str, bool, str]]:
    """Verify Swagger/OpenAPI schema generation and docs route."""
    checks: list[tuple[str, bool, str]] = []
    try:
        schema = app.openapi()
        schema_ok = True
        detail = ""
    except Exception as exc:  # noqa: BLE001
        schema_ok = False
        detail = f"raised {type(exc).__name__}"
        schema = {}

    checks.append(("OpenAPI schema generated", schema_ok, detail or "generated"))
    if schema_ok:
        paths = schema.get("paths", {})
        checks.append(
            ("OpenAPI has /health", "/health" in paths, "path present")
        )
        checks.append(
            ("OpenAPI has /ready", "/ready" in paths, "path present")
        )
        checks.append(
            ("OpenAPI has /api/v1/verify-card", "/api/v1/verify-card" in paths, "path present")
        )
        # verify-card content type is multipart/form-data
        vc = paths.get("/api/v1/verify-card", {}).get("post", {})
        try:
            content = vc["requestBody"]["content"]["multipart/form-data"]
            checks.append(
                (
                    f"verify-card is multipart/form-data ({list(content)})",
                    True,
                    "content-type multipart/form-data",
                )
            )
        except Exception as exc:  # noqa: BLE001
            checks.append(
                (
                    "verify-card is multipart/form-data",
                    False,
                    f"missing: {type(exc).__name__}",
                )
            )

    # Docs route returns 200 (environment != production).
    r = client.get("/docs")
    checks.append(("GET /docs returns 200", r.status_code == 200, f"status={r.status_code}"))
    return checks


def main() -> int:
    print("=" * 72)
    print("KARATE AI ENGINE — SMOKE TEST (Phase 1 architecture)")
    print("=" * 72)

    results: list[tuple[str, bool, str]] = []
    failures = 0

    # 1. Build real settings + container + app.
    try:
        settings = Settings()
        container = Container(settings)
        app = create_app(settings=settings, container=container)
        client = TestClient(app)
        results.append(("FastAPI app starts", True, "app factory + container created"))
    except Exception as exc:  # noqa: BLE001
        print(f"FATAL: could not build app/container: {type(exc).__name__}: {exc}")
        return 1

    # 2. DI resolution checks.
    results.extend(_di_checks(container))

    # 3. Placeholder provider checks.
    results.extend(_provider_checks(container))

    # 4. Endpoint + auth checks.
    results.extend(_endpoint_checks(client, settings.api_key))

    # 5. OpenAPI / Swagger checks.
    results.extend(_openapi_checks(app, client))

    # 6. Report.
    elapsed = time.perf_counter() - START
    print("\n--- SMOKE TEST RESULTS ---")
    for name, ok, detail in results:
        status = "PASS" if ok else "FAIL"
        print(f"  [{status}] {name} — {detail}")
        if not ok:
            failures += 1

    print("\n--- ENVIRONMENT ---")
    print(f"  Python version : {sys.version.split()[0]}")
    try:
        import fastapi

        print(f"  FastAPI version: {fastapi.__version__}")
    except Exception:  # noqa: BLE001
        print("  FastAPI version: unknown")
    print(f"  Environment    : {settings.environment}")
    print(f"  OpenAPI title  : {app.title} v{app.version}")
    print(f"  Execution time : {elapsed:.3f}s")
    print(f"  Checks run     : {len(results)}")
    print(f"  Failed         : {failures}")

    print("\n" + "=" * 72)
    if failures == 0:
        print("SMOKE TEST: ALL CHECKS PASSED ✓")
        print("=" * 72)
        return 0
    print(f"SMOKE TEST: {failures} CHECK(S) FAILED ✗")
    print("=" * 72)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
