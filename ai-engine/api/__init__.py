"""API layer package.

This is the only place the outside world touches. It contains the HTTP routers,
request/response handling, and middleware (auth, error handling, request-id).
The controllers depend only on service interfaces — never on providers or
models directly.
"""

from api.api import router

__all__ = ["router"]
