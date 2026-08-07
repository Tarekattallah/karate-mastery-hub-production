"""Domain model for the full verification report produced by the pipeline."""

from __future__ import annotations

from typing import Any

from dto.enums import Decision


class VerificationReport:
    """Internal mutable report built by the pipeline before it is mapped to a DTO.

    Services and pipeline steps write into this object; the presenter layer
    maps it to `dto.verify.VerifyCardResponsePayload` for the API response.
    """

    __slots__ = (
        "overall_decision",
        "overall_confidence",
        "processing_time_ms",
        "validation_passed",
        "processing_stage",
        "image_validation",
        "document_intelligence",
        "field_results",
        "warnings",
        "errors",
    )

    def __init__(self) -> None:
        self.overall_decision: Decision = Decision.REVIEW
        self.overall_confidence: float = 0.0
        self.processing_time_ms: int = 0
        self.validation_passed: bool = True
        self.processing_stage: str = ""
        self.image_validation: dict[str, Any] | None = None
        self.document_intelligence: dict[str, Any] | None = None
        self.field_results: dict[str, dict[str, Any]] = {}
        self.warnings: list[dict[str, Any]] = []
        self.errors: list[dict[str, Any]] = []

    def add_field_result(self, name: str, result: dict[str, Any]) -> None:
        self.field_results[name] = result

    def add_warning(self, code: str, message: str, field: str | None = None) -> None:
        self.warnings.append({"code": code, "message": message, "field": field})

    def add_error(self, code: str, message: str, field: str | None = None) -> None:
        self.errors.append({"code": code, "message": message, "field": field})
