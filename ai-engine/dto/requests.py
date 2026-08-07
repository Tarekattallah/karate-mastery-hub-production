"""HTTP request/response wrappers for the public API.

These are the raw wire-level models. The meaningful business payloads live in
`dto/verify.py`; this module only adds the transport-level envelope (e.g. the
multipart request body and the generic response envelope).
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field

from dto.verify import VerifyCardResponsePayload


class RegistrationData(BaseModel):
    """The user-entered referee data the engine must compare against the card.

    All fields are optional because a user may not have completed every field.
    The engine only reports on fields present in this payload.
    """

    fullName: str | None = None
    fileNumber: str | None = None
    birthDate: str | None = None
    belt: str | None = None
    refereeGrade: str | None = None
    region: str | None = None
    cardSeason: str | None = None
    renewalDate: str | None = None


class VerifyCardRequest(BaseModel):
    """Declarative definition of the multipart request body.

    FastAPI does not model multipart fields with a single BaseModel; this class
    documents the contract and is used by the OpenAPI schema generator. The
    actual endpoint signature is:

        POST /api/v1/verify-card
        Content-Type: multipart/form-data

        - image: UploadFile            (the referee ID card image)
        - registrationData: str        (JSON string; parsed into RegistrationData)
    """

    image: Any = Field(description="The uploaded referee ID card image (multipart file)")
    registrationData: str = Field(
        description="JSON-serialized RegistrationData carrying the user-entered fields"
    )


class VerifyCardResponse(BaseModel):
    """Generic API envelope returned by the engine.

    The engine returns a single JSON object: the payload is either the
    verification report (on success) or an error description (on failure).
    """

    success: bool = Field(..., description="Whether the request completed successfully")
    payload: VerifyCardResponsePayload | None = None
    error: str | None = None


class HealthResponse(BaseModel):
    """Liveness response returned by GET /api/v1/health."""

    status: str = "ok"
    service: str = "karate-ai-engine"
    version: str = "0.1.0"
    environment: str = "development"
    providers: dict[str, str] = Field(default_factory=dict)
