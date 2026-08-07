"""Confidence service — computes per-field and overall confidence scores."""

from __future__ import annotations

from abc import ABC, abstractmethod


class ConfidenceService(ABC):
    """Computes confidence scores for individual fields and the overall report."""

    @abstractmethod
    def field_confidence(self, field_name: str, score: float) -> float:
        """Normalize/validate a raw field-level confidence to [0, 100]."""
        raise NotImplementedError

    @abstractmethod
    def overall_confidence(self, scores: dict[str, float]) -> float:
        """Aggregate per-field scores into an overall confidence in [0, 100]."""
        raise NotImplementedError


class ConfidenceServiceImpl(ConfidenceService):
    """Minimal confidence implementation (weighted/mean aggregation).

    Phase 1 keeps this intentionally simple (mean). Weighted/advanced
    aggregation rules are plugged in later without changing callers.
    """

    def field_confidence(self, field_name: str, score: float) -> float:
        return max(0.0, min(100.0, float(score)))

    def overall_confidence(self, scores: dict[str, float]) -> float:
        if not scores:
            return 0.0
        return round(sum(scores.values()) / len(scores), 2)
