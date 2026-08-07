"""HTTP middleware: API-key auth, request-id, and error handling."""

from __future__ import annotations

import uuid
from collections.abc import Awaitable, Callable
from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from config.settings import Settings

CallNext = Callable[[Request], Awaitable[Any]]


class ApiKeyAuthMiddleware(BaseHTTPMiddleware):
    """Rejects requests that do not present the correct `X-API-Key` header."""

    def __init__(self, app: Any, settings: Settings) -> None:
        super().__init__(app)
        self._settings = settings

    async def dispatch(self, request: Request, call_next: CallNext) -> Any:
        # Liveness / readiness endpoints are public (no auth).
        if request.url.path in {"/health", "/ready", "/api/v1/health"}:
            return await call_next(request)

        # Swagger docs / OpenAPI schema are public in non-production environments.
        if self._settings.environment != "production" and request.url.path in {
            "/docs",
            "/openapi.json",
        }:
            return await call_next(request)

        provided = request.headers.get("x-api-key", "")
        if not provided or not self._optional_equal(provided, self._settings.api_key):
            return JSONResponse(
                status_code=401,
                content={"success": False, "error": "Invalid or missing API key"},
            )
        return await call_next(request)

    @staticmethod
    def _optional_equal(a: str, b: str) -> bool:
        # Constant-time-ish comparison (avoid timing oracle).
        import hmac

        return hmac.compare_digest(a.encode(), b.encode())


class RequestIdMiddleware(BaseHTTPMiddleware):
    """Attaches a request id to every request and response for tracing."""

    async def dispatch(self, request: Request, call_next: CallNext) -> Any:
        request_id = request.headers.get("x-request-id") or uuid.uuid4().hex
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["x-request-id"] = request_id
        return response

