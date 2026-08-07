"""Shared pytest fixtures for the AI Verification Engine."""

from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

# Ensure a valid non-default API key is available for tests.
os.environ.setdefault("AI_API_KEY", "test-api-key")

from app.container import Container  # noqa: E402
from app.factory import create_app  # noqa: E402
from config.settings import Settings  # noqa: E402


@pytest.fixture(scope="session")
def settings() -> Settings:
    return Settings()  # reads from env (AI_API_KEY set above)


@pytest.fixture(scope="session")
def container(settings: Settings) -> Container:
    return Container(settings)


@pytest.fixture(scope="session")
def client(container: Container) -> TestClient:
    app = create_app(container=container)
    return TestClient(app)


@pytest.fixture
def api_key() -> str:
    return "test-api-key"
