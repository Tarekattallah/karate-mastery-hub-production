"""FastAPI application factory."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.api import router as api_router
from api.errors import register_exception_handlers
from api.middleware import ApiKeyAuthMiddleware, RequestIdMiddleware
from api.routes.liveness import router as liveness_router
from app.container import Container
from config.settings import Settings, get_settings

APP_VERSION = "0.1.0"


def create_app(
    settings: Settings | None = None,
    container: Container | None = None,
) -> FastAPI:
    """Build and return a configured FastAPI application.

    Args:
        settings: Optional validated Settings (defaults to `get_settings()`).
        container: Optional pre-built Container (used by tests to inject fakes).
    """
    settings = settings or get_settings()
    container = container or Container(settings)

    app = FastAPI(
        title="Karate AI Verification Engine",
        version=APP_VERSION,
        description=(
            "Enterprise AI Verification Engine for Karate Mastery Hub. "
            "Phase 1: architecture only — no OCR or AI models yet."
        ),
        docs_url="/docs" if settings.environment != "production" else None,
        redoc_url=None,
    )

    app.state.container = container

    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Custom middleware (request-id, API-key auth)
    app.add_middleware(RequestIdMiddleware)
    app.add_middleware(ApiKeyAuthMiddleware, settings=settings)

    # Routers
    app.include_router(liveness_router)  # root-level /health and /ready (no auth)
    app.include_router(api_router, prefix="/api/v1")

    # Exception handlers
    register_exception_handlers(app)

    return app


def build_container(settings: Settings | None = None) -> Container:
    """Build the dependency container (used by tooling and tests)."""
    settings = settings or get_settings()
    return Container(settings)
