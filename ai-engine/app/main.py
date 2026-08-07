"""Application entry point for `uvicorn app.main:app`.

Run with:
    uvicorn app.main:app --reload --port 8000
or:
    python -m uvicorn app.main:app --reload --port 8000
"""

from __future__ import annotations

import logging

from fastapi import FastAPI

from app.factory import create_app
from config.settings import get_settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def build_app() -> FastAPI:
    settings = get_settings()
    logger.info(
        "Starting Karate AI Verification Engine (env=%s, providers=%s)",
        settings.environment,
        {
            "image_validation": settings.image_validation_provider,
            "ocr": settings.ocr_provider,
            "semantic": settings.semantic_matcher_provider,
            "normalizer": settings.normalizer_provider,
            "model": settings.model_provider,
        },
    )
    return create_app(settings)


app = build_app()
