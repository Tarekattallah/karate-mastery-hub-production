"""Shared context threaded through the verification pipeline."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from dto.requests import RegistrationData
from models.document_intelligence import DocumentIntelligenceReport
from models.image_validation import ImageValidationReport
from models.referee_card import RefereeCard
from models.verification_report import VerificationReport


@dataclass
class PipelineContext:
    """Mutable state passed between pipeline steps.

    Each step reads the inputs it needs and writes its outputs into the context
    so the next step can consume them. This keeps steps decoupled from each
    other and makes the pipeline easy to unit-test.
    """

    image_bytes: bytes
    registration_data: RegistrationData
    options: dict[str, Any] = field(default_factory=dict)

    card: RefereeCard = field(default_factory=RefereeCard)
    report: VerificationReport = field(default_factory=VerificationReport)

    # Image-validation output (Phase 2.1). `stop` short-circuits the pipeline
    # (e.g. when validation fails, before OCR).
    validation_report: ImageValidationReport | None = None
    # Document-intelligence output (Phase 2.2): detection + OCR report.
    document_intelligence_report: DocumentIntelligenceReport | None = None
    original_image: bytes | None = None
    processed_image: bytes | None = None
    stop: bool = False
    # Per-stage execution times in ms, e.g. {"image_validation": 18}.
    processing_times: dict[str, int] = field(default_factory=dict)

    # Normalized user-entered values per field name (for semantic matching).
    normalized_registration: dict[str, str] = field(default_factory=dict)
    # Normalized detected values per field name.
    normalized_detected: dict[str, str] = field(default_factory=dict)
    # Per-field semantic confidence scores {field_name: 0-100}.
    match_scores: dict[str, float] = field(default_factory=dict)
    # Per-field verification comparisons (Phase 2.3-2.5).
    field_comparisons: dict[str, Any] = field(default_factory=dict)

    # Start timestamp (ms) for processing-time measurement.
    started_at_ms: int = 0
