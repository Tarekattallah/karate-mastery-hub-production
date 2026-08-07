"""Domain model for a single per-field verification comparison (Phase 2.3–2.5).

Produced by a `VerificationMatcherProvider` and consumed by the pipeline. It is
an internal, engine-facing object (NOT a wire DTO). The presenter maps it into
the public API contract.
"""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class FieldComparison:
    """Result of comparing one entered value against one detected card value.

    Attributes:
        enteredValue: The user-entered value (raw, as submitted).
        detectedValue: The value detected on the card (raw, as extracted).
        matched: Whether the two values are considered a match.
        similarity: A similarity score in [0, 100] (higher = more similar).
        confidence: A match confidence in [0, 100] (higher = more confident).
        notes: Human-readable notes explaining the comparison result.
    """

    enteredValue: str = ""
    detectedValue: str = ""
    matched: bool = False
    similarity: float = 0.0
    confidence: float = 0.0
    notes: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, object]:
        return {
            "enteredValue": self.enteredValue,
            "detectedValue": self.detectedValue,
            "matched": self.matched,
            "similarity": self.similarity,
            "confidence": self.confidence,
            "notes": self.notes,
        }
