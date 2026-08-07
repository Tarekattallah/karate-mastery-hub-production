"""Decision service — derives the final PASS / REVIEW / FAIL decision."""

from __future__ import annotations

from abc import ABC, abstractmethod

from dto.enums import Decision


class DecisionService(ABC):
    """Derives an overall decision from confidence and pipeline results."""

    @abstractmethod
    def decide(self, overall_confidence: float) -> Decision:
        """Return the decision for the given overall confidence."""
        raise NotImplementedError


class DecisionServiceImpl(DecisionService):
    """Threshold-based decision service.

    Phase 1: hard thresholds. In future phases this can be upgraded to a
    rules-engine or a trained decision model without changing callers.
    """

    def __init__(self, pass_threshold: float, review_threshold: float) -> None:
        self._pass_threshold = pass_threshold
        self._review_threshold = review_threshold

    def decide(self, overall_confidence: float) -> Decision:
        if overall_confidence >= self._pass_threshold:
            return Decision.PASS
        if overall_confidence >= self._review_threshold:
            return Decision.REVIEW
        return Decision.FAIL
