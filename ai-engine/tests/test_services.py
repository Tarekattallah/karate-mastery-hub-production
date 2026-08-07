"""Unit tests for the service layer."""

from __future__ import annotations

from dto.enums import Decision
from services.confidence_service import ConfidenceServiceImpl
from services.decision_service import DecisionServiceImpl


def test_confidence_service_clamps_range() -> None:
    svc = ConfidenceServiceImpl()
    assert svc.field_confidence("fullName", 150.0) == 100.0
    assert svc.field_confidence("fullName", -5.0) == 0.0
    assert svc.field_confidence("fullName", 88.5) == 88.5


def test_confidence_service_overall_empty() -> None:
    svc = ConfidenceServiceImpl()
    assert svc.overall_confidence({}) == 0.0


def test_decision_service_thresholds() -> None:
    svc = DecisionServiceImpl(pass_threshold=80.0, review_threshold=60.0)
    assert svc.decide(90.0) == Decision.PASS
    assert svc.decide(70.0) == Decision.REVIEW
    assert svc.decide(30.0) == Decision.FAIL
