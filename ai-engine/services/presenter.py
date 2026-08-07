"""Presenter — maps internal domain report to the public DTO.

The presenter is the anti-corruption layer between the internal (mutable)
VerificationReport and the external (immutable, validated) DTO contract. Using
explicit mapping keeps the API stable even when internal models evolve.
"""

from __future__ import annotations

import base64
from typing import Any

from dto.enums import FieldName
from dto.verify import (
    BoundingBoxResult,
    DocumentIntelligenceResult,
    FieldResult,
    ImageValidationResult,
    VerificationError,
    VerifyCardResponsePayload,
    WarningMessage,
)
from models.verification_report import VerificationReport


class ReportPresenter:
    """Converts a VerificationReport into a VerifyCardResponsePayload DTO."""

    def to_dto(self, report: VerificationReport) -> VerifyCardResponsePayload:
        fields: dict[FieldName, FieldResult] = {}
        image_validation = _map_image_validation(report.image_validation)
        document_intelligence = _map_document_intelligence(report.document_intelligence)
        for name, result in report.field_results.items():
            try:
                field_name = FieldName(name)
            except ValueError:
                continue  # Unknown field names never reach the public contract
            fields[field_name] = FieldResult(
                entered=result.get("entered", ""),
                detected=result.get("detected", ""),
                matched=bool(result.get("matched", False)),
                confidence=float(result.get("confidence", 0.0)),
            )

        warnings = [
            WarningMessage(
                code=w.get("code", "UNKNOWN"),
                message=w.get("message", ""),
                field=_safe_field(w.get("field")),
            )
            for w in report.warnings
        ]
        errors = [
            VerificationError(
                code=e.get("code", "UNKNOWN"),
                message=e.get("message", ""),
                field=_safe_field(e.get("field")),
            )
            for e in report.errors
        ]

        return VerifyCardResponsePayload(
            overallDecision=report.overall_decision,
            overallConfidence=report.overall_confidence,
            processingTimeMs=report.processing_time_ms,
            validationPassed=report.validation_passed,
            processingStage=report.processing_stage,
            imageValidation=image_validation,
            documentIntelligence=document_intelligence,
            fields=fields,
            warnings=warnings,
            errors=errors,
        )


def _map_document_intelligence(
    data: dict[str, Any] | None,
) -> DocumentIntelligenceResult | None:
    if not data:
        return None
    bbox = data.get("boundingBox")
    bounding_box = None
    if bbox:
        bounding_box = BoundingBoxResult(
            x=int(bbox.get("x", 0)),
            y=int(bbox.get("y", 0)),
            width=int(bbox.get("width", 0)),
            height=int(bbox.get("height", 0)),
        )
    # Encode croppedImage bytes as base64 string for the wire contract.
    cropped_bytes = data.get("croppedImage")
    cropped_b64: str | None = None
    if cropped_bytes is not None:
        cropped_b64 = base64.b64encode(cropped_bytes).decode("ascii")
    return DocumentIntelligenceResult(
        documentDetected=bool(data.get("documentDetected", False)),
        multipleDocuments=bool(data.get("multipleDocuments", False)),
        boundingBox=bounding_box,
        rotation=int(data.get("rotation", 0)),
        perspectiveCorrected=bool(data.get("perspectiveCorrected", False)),
        confidence=float(data.get("confidence", 0.0)),
        rawOcrText=data.get("rawOcrText", ""),
        croppedImage=cropped_b64,
    )


def _map_image_validation(data: dict[str, Any] | None) -> ImageValidationResult | None:
    if not data:
        return None
    return ImageValidationResult(
        valid=bool(data.get("valid", False)),
        format=data.get("format", ""),
        rotation=int(data.get("rotation", 0)),
        blurScore=float(data.get("blurScore", 0.0)),
        brightness=float(data.get("brightness", 0.0)),
        contrast=float(data.get("contrast", 0.0)),
        noiseLevel=float(data.get("noiseLevel", 0.0)),
        imageWidth=int(data.get("imageWidth", 0)),
        imageHeight=int(data.get("imageHeight", 0)),
    )


def _safe_field(value: str | None) -> FieldName | None:
    if value is None:
        return None
    try:
        return FieldName(value)
    except ValueError:
        return None
