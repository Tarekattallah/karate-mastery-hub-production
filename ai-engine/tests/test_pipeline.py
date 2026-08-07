"""Unit tests for the verification pipeline."""

from __future__ import annotations

from typing import Any

import pytest

from dto.requests import RegistrationData
from models.document_intelligence import DocumentIntelligenceReport
from pipelines.context import PipelineContext
from pipelines.pipeline import VerificationPipeline
from pipelines.steps import (
    ConfidenceCalculationStep,
    DecisionGenerationStep,
    DocumentUnderstandingStep,
)
from providers.base import DocumentIntelligenceProvider


class _FakeDocumentIntelligenceProvider(DocumentIntelligenceProvider):
    """A stub provider that returns a fixed report."""

    name = "fake"

    async def analyze(
        self, image: bytes, options: dict[str, Any] | None = None
    ) -> DocumentIntelligenceReport:
        report = DocumentIntelligenceReport()
        report.documentDetected = True
        report.multipleDocuments = False
        report.rawOcrText = "RAW OCR TEXT"
        report.confidence = 88.0
        return report


@pytest.mark.asyncio
async def test_pipeline_runs_all_steps() -> None:
    from dto.enums import Decision
    from models.field_comparison import FieldComparison

    steps = [
        ConfidenceCalculationStep(
            field_weights={"fullName": 1.0}
        ),
        DecisionGenerationStep(pass_threshold=80.0, review_threshold=60.0),
    ]
    pipeline = VerificationPipeline(steps)
    assert pipeline.step_names == ["confidence_calculation", "decision_generation"]

    ctx = PipelineContext(
        image_bytes=b"abc",
        registration_data=RegistrationData(fullName="Tareq"),
    )
    ctx.field_comparisons = {
        "fullName": FieldComparison(
            enteredValue="Tareq",
            detectedValue="Tareq",
            matched=True,
            similarity=100.0,
            confidence=90.0,
        )
    }
    result = await pipeline.run(ctx)
    assert result.report.overall_confidence == 90.0
    assert result.report.overall_decision == Decision.PASS
    assert result.report.processing_time_ms >= 0


@pytest.mark.asyncio
async def test_pipeline_empty_pipeline_raises() -> None:
    with pytest.raises(ValueError):
        VerificationPipeline([])


@pytest.mark.asyncio
async def test_document_understanding_step_stores_report() -> None:
    """The DocumentUnderstandingStep stores the report and mirrors raw OCR text."""
    step = DocumentUnderstandingStep(_FakeDocumentIntelligenceProvider())
    ctx = PipelineContext(
        image_bytes=b"abc",
        registration_data=RegistrationData(fullName="Tareq"),
    )
    await step.run(ctx)

    assert ctx.document_intelligence_report is not None
    assert ctx.document_intelligence_report.documentDetected is True
    assert ctx.card.raw_text == "RAW OCR TEXT"
    assert ctx.report.document_intelligence is not None
    assert ctx.report.document_intelligence["rawOcrText"] == "RAW OCR TEXT"
    assert ctx.report.document_intelligence["confidence"] == 88.0
    assert "document_understanding" in ctx.processing_times
