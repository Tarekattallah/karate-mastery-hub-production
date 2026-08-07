"""Top-level API router aggregating all route modules."""

from __future__ import annotations

from fastapi import APIRouter

from api.routes import health_router, verify_router

router = APIRouter()
router.include_router(health_router)
router.include_router(verify_router)
