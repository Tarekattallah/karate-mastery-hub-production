"""Root-level liveness (`/health`) and readiness (`/ready`) endpoints.

These are exposed at the root (no `/api/v1` prefix) so orchestrators and
probes (Kubernetes, load balancers, uptime checks) can reach them without
needing an API key.
"""

from __future__ import annotations

from fastapi import APIRouter, Request

from dto.requests import HealthResponse

router = APIRouter(tags=["liveness"])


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


@router.get("/ready", response_model=HealthResponse)
async def ready(request: Request) -> HealthResponse:
    """Return service readiness (all dependencies / providers are up)."""
    container = request.app.state.container
    return HealthResponse(
        status="ok",
        service="karate-ai-engine",
        version="0.1.0",
        environment=container.settings.environment,
        providers=container.provider_summary(),
    )
