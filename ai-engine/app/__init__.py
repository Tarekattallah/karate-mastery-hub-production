"""Application composition root.

This package wires together configuration, providers, pipeline, services and
the API layer into a runnable FastAPI application. It also exposes the two
entry points used by tooling:

- `create_app()` — build the FastAPI app (used by uvicorn and tests)
- `build_container()` — build the dependency graph (used by tests)
"""

from app.container import Container
from app.factory import create_app

__all__ = ["Container", "create_app"]
