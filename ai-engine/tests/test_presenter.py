"""Unit tests for the report presenter (domain -> DTO mapping)."""

from __future__ import annotations

from dto.enums import Decision, FieldName
from models.verification_report import VerificationReport
from services.presenter import ReportPresenter


def test_presenter_maps_report_to_dto() -> None:
    report = VerificationReport()
    report.overall_decision = Decision.PASS
    report.overall_confidence = 97.5
    report.processing_time_ms = 840
    report.add_field_result(
        "fullName",
        {"entered": "Tareq", "detected": "Tareq", "matched": True, "confidence": 99.4},
    )
    report.add_warning("LOW_LIGHT", "Image may be dark", field="fullName")

    dto = ReportPresenter().to_dto(report)
    assert dto.overallDecision == Decision.PASS
    assert dto.overallConfidence == 97.5
    assert dto.processingTimeMs == 840
    assert dto.fields[FieldName.FULL_NAME].entered == "Tareq"
    assert dto.fields[FieldName.FULL_NAME].matched is True
    assert dto.warnings[0].code == "LOW_LIGHT"


def test_presenter_filters_unknown_fields() -> None:
    report = VerificationReport()
    report.add_field_result("notAField", {"entered": "x", "detected": "", "matched": False})
    dto = ReportPresenter().to_dto(report)
    assert "notAField" not in dto.fields


def test_presenter_maps_document_intelligence() -> None:
    report = VerificationReport()
    report.document_intelligence = {
        "documentDetected": True,
        "multipleDocuments": False,
        "boundingBox": {"x": 10, "y": 20, "width": 300, "height": 180},
        "rotation": 90,
        "perspectiveCorrected": True,
        "confidence": 91.5,
        "rawOcrText": "some raw text",
    }
    dto = ReportPresenter().to_dto(report)
    assert dto.documentIntelligence is not None
    assert dto.documentIntelligence.documentDetected is True
    assert dto.documentIntelligence.multipleDocuments is False
    assert dto.documentIntelligence.boundingBox is not None
    assert dto.documentIntelligence.boundingBox.x == 10
    assert dto.documentIntelligence.boundingBox.width == 300
    assert dto.documentIntelligence.rotation == 90
    assert dto.documentIntelligence.perspectiveCorrected is True
    assert dto.documentIntelligence.confidence == 91.5
    assert dto.documentIntelligence.rawOcrText == "some raw text"


def test_presenter_document_intelligence_none() -> None:
    report = VerificationReport()
    dto = ReportPresenter().to_dto(report)
    assert dto.documentIntelligence is None
