"""Liveness / readiness endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Request

from dto.requests import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health(request: Request) -> HealthResponse:
    """Return service liveness and the active provider configuration."""
    container = request.app.state.container
    return HealthResponse(
        status="ok",
        service="karate-ai-engine",
        version="0.1.0",
        environment=container.settings.environment,
        providers=container.provider_summary(),
    )
