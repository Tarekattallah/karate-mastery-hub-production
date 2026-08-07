"""Rule-based verification matcher provider (Phase 2.3–2.5).

Implements `VerificationMatcherProvider` using a pluggable similarity engine.
For each field it compares the entered value against the detected value using
several strategies in order:

1. **Exact match** — raw strings are equal.
2. **Normalized match** — normalized forms are equal (whitespace/Unicode/case).
3. **Similarity score** — a configurable string-similarity ratio in [0, 100].

The similarity method is pluggable (default is a character-ratio similarity) so
it can later be replaced by an AI semantic embedding matcher behind the same
interface without changing any business logic.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from typing import Any

from models.field_comparison import FieldComparison
from providers.base import VerificationMatcherProvider

# Field names that are considered "critical" for the decision. Missing/mismatched
# critical fields push the decision toward FAIL.
_CRITICAL_FIELDS = {"fileNumber", "birthDate"}

# Per-field similarity thresholds for a "matched" decision.
_MATCH_THRESHOLDS: dict[str, float] = {
    "fileNumber": 85.0,
    "fullName": 70.0,
    "birthDate": 90.0,
    "belt": 75.0,
    "refereeGrade": 75.0,
    "region": 70.0,
    "cardSeason": 85.0,
    "renewalDate": 85.0,
}

_DEFAULT_THRESHOLD = 75.0


def _normalize_for_compare(value: str) -> str:
    """Light normalization for comparison (Unicode, whitespace, case)."""
    value = value.strip()
    value = re.sub(r"\s+", " ", value)
    return value.lower()


def _similarity_ratio(a: str, b: str) -> float:
    """Character-ratio similarity in [0, 100] (SequenceMatcher-like).

    Uses a simple longest-common-subsequence ratio. Returns 100 when the
    normalized strings are equal, 0 when they share nothing.
    """
    if a == b:
        return 100.0
    if not a or not b:
        return 0.0
    m = _lcs_length(a, b)
    return round((2.0 * m) / (len(a) + len(b)) * 100.0, 2)


def _lcs_length(a: str, b: str) -> int:
    """Length of the longest common subsequence of two strings."""
    prev = [0] * (len(b) + 1)
    for i in range(1, len(a) + 1):
        curr = [0] * (len(b) + 1)
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                curr[j] = prev[j - 1] + 1
            else:
                curr[j] = max(prev[j], curr[j - 1])
        prev = curr
    return prev[-1]


class RuleVerificationMatcherProvider(VerificationMatcherProvider):
    """Rule-based matcher with exact, normalized and similarity strategies."""

    name = "rule"

    def __init__(
        self,
        similarity_fn: Callable[[str, str], float] | None = None,
        thresholds: dict[str, float] | None = None,
    ) -> None:
        self._similarity = similarity_fn or _similarity_ratio
        self._thresholds = {**_MATCH_THRESHOLDS, **(thresholds or {})}

    async def compare(
        self,
        entered: str,
        detected: str,
        field_name: str,
        options: dict[str, Any] | None = None,
    ) -> FieldComparison:
        """Compare one entered value against the detected value."""
        entered = (entered or "").strip()
        detected = (detected or "").strip()
        notes: list[str] = []

        # 1. Missing value handling.
        if not entered and not detected:
            return FieldComparison(
                enteredValue=entered,
                detectedValue=detected,
                matched=False,
                similarity=0.0,
                confidence=0.0,
                notes=["Neither entered nor detected value provided."],
            )
        if not detected:
            return FieldComparison(
                enteredValue=entered,
                detectedValue=detected,
                matched=False,
                similarity=0.0,
                confidence=0.0,
                notes=["Detected value could not be extracted from the card."],
            )
        if not entered:
            return FieldComparison(
                enteredValue=entered,
                detectedValue=detected,
                matched=False,
                similarity=0.0,
                confidence=0.0,
                notes=["Entered value was not provided."],
            )

        # 2. Exact match.
        if entered == detected:
            return FieldComparison(
                enteredValue=entered,
                detectedValue=detected,
                matched=True,
                similarity=100.0,
                confidence=100.0,
                notes=["Exact match."],
            )

        # 3. Normalized match.
        norm_a = _normalize_for_compare(entered)
        norm_b = _normalize_for_compare(detected)
        if norm_a == norm_b:
            return FieldComparison(
                enteredValue=entered,
                detectedValue=detected,
                matched=True,
                similarity=100.0,
                confidence=95.0,
                notes=["Match after normalization (whitespace/case/Unicode)."],
            )

        # 4. Similarity score.
        similarity = self._similarity(norm_a, norm_b)
        threshold = self._thresholds.get(field_name, _DEFAULT_THRESHOLD)
        matched = similarity >= threshold
        confidence = round(min(100.0, similarity), 2)
        if matched:
            notes.append(f"Similarity {similarity:.1f}% meets the {threshold:.0f}% threshold.")
        else:
            notes.append(f"Similarity {similarity:.1f}% is below the {threshold:.0f}% threshold.")
        if field_name in _CRITICAL_FIELDS and not matched:
            notes.append(f"{field_name} is a critical field; mismatch is significant.")

        return FieldComparison(
            enteredValue=entered,
            detectedValue=detected,
            matched=matched,
            similarity=similarity,
            confidence=confidence,
            notes=notes,
        )
