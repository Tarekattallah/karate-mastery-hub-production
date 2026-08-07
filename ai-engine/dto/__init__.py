"""DTO (Data Transfer Object) package.

This package defines the public API contracts of the AI Verification Engine.
DTOs are the ONLY thing that crosses the network boundary. They are plain
data models (Pydantic) with no business logic — the domain models in
`models/` are the internal representation used by services and pipelines.

Re-export the public contracts for convenient imports.
"""

from dto.enums import Decision, FieldName, VerificationStatus
from dto.requests import (
    HealthResponse,
    RegistrationData,
    VerifyCardRequest,
    VerifyCardResponse,
)
from dto.verify import (
    BoundingBoxResult,
    DocumentIntelligenceResult,
    FieldResult,
    ImageValidationResult,
    VerificationError,
    VerifyCardResponsePayload,
    WarningMessage,
)

__all__ = [
    "Decision",
    "FieldName",
    "VerificationStatus",
    "RegistrationData",
    "VerifyCardRequest",
    "VerifyCardResponse",
    "HealthResponse",
    "FieldResult",
    "ImageValidationResult",
    "BoundingBoxResult",
    "DocumentIntelligenceResult",
    "VerificationError",
    "WarningMessage",
    "VerifyCardResponsePayload",
]
