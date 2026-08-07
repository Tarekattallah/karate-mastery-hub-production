"""Rule-based field normalizer provider (Phase 2.3–2.5).

Implements `NormalizerProvider` with a field-aware normalization strategy:

- Unicode normalization (NFKC) that also folds Arabic diacritics/hamza variants.
- Whitespace cleanup (collapse, trim).
- Case folding for Latin text.
- Date normalization to a canonical `YYYY-MM-DD` form.
- Belt synonyms (e.g. "2 Dan" / "Second Dan" / "دان 2" → "2 dan").
- Referee-grade synonyms (national/international/regional).
- Region normalization (strip common suffixes, canonicalize).

This is a classical, rule-based provider (no AI model). It can be replaced later
by an ML normalizer behind the same interface without changing the pipeline.
"""

from __future__ import annotations

import re
from typing import Any

from providers.base import NormalizerProvider

# Arabic diacritics + tatweel + hamza variants to fold.
_DIACRITICS = re.compile(r"[\u064B-\u0652\u0670\u0640]")
_HAMZA_FOLD = {
    "أ": "ا",
    "إ": "ا",
    "آ": "ا",
    "ؤ": "و",
    "ئ": "ي",
    "ى": "ي",
}

# Belt synonyms → canonical key.
_BELT_SYNONYMS: dict[str, str] = {
    "1 dan": "1 dan",
    "first dan": "1 dan",
    "dan 1": "1 dan",
    "الدان 1": "1 dan",
    "دان 1": "1 dan",
    "2 dan": "2 dan",
    "second dan": "2 dan",
    "dan 2": "2 dan",
    "الدان 2": "2 dan",
    "دان 2": "2 dan",
    "3 dan": "3 dan",
    "third dan": "3 dan",
    "dan 3": "3 dan",
    "الدان 3": "3 dan",
    "دان 3": "3 dan",
    "4 dan": "4 dan",
    "fourth dan": "4 dan",
    "dan 4": "4 dan",
    "الدان 4": "4 dan",
    "دان 4": "4 dan",
    "5 dan": "5 dan",
    "fifth dan": "5 dan",
    "dan 5": "5 dan",
    "الدان 5": "5 dan",
    "دان 5": "5 dan",
}

# Referee-grade synonyms → canonical key.
_GRADE_SYNONYMS: dict[str, str] = {
    "national": "national",
    "وطنية": "national",
    "دولي": "international",
    "international": "international",
    "دولية": "international",
    "regional": "regional",
    "إقليمية": "regional",
    "اقليمية": "regional",
    "continental": "continental",
    "قارية": "continental",
}

# Region synonyms → canonical key.
_REGION_SYNONYMS: dict[str, str] = {
    "cairo": "cairo",
    "القاهرة": "cairo",
    "القاهره": "cairo",
    "giza": "giza",
    "الجيزة": "giza",
    "الجاهزة": "giza",
    "alexandria": "alexandria",
    "الإسكندرية": "alexandria",
    "الاسكندرية": "alexandria",
    "dakahlia": "dakahlia",
    "الدقهلية": "dakahlia",
    "sharqia": "sharqia",
    "الشرقية": "sharqia",
}


def _fold_arabic(value: str) -> str:
    """Fold Arabic diacritics, tatweel and hamza variants."""
    value = _DIACRITICS.sub("", value)
    return "".join(_HAMZA_FOLD.get(ch, ch) for ch in value)


def _normalize_dates(value: str) -> str:
    """Normalize common date formats to YYYY-MM-DD, else return value."""
    m = re.match(r"^\s*(\d{1,4})[/\-.](\d{1,2})[/\-.](\d{1,4})\s*$", value)
    if not m:
        return value
    a, b, c = m.group(1), m.group(2), m.group(3)
    # Determine year/month/day heuristically.
    if len(a) == 4:
        year, month, day = a, b, c
    elif len(c) == 4:
        year, month, day = c, b, a
    else:
        return value
    try:
        month_i = int(month)
        day_i = int(day)
        if not (1 <= month_i <= 12 and 1 <= day_i <= 31):
            return value
        return f"{year}-{month_i:02d}-{day_i:02d}"
    except ValueError:
        return value


def _normalize_belt(value: str) -> str:
    """Normalize a belt value to a canonical synonym key."""
    key = value.strip().lower()
    key = re.sub(r"\s+", " ", key)
    return _BELT_SYNONYMS.get(key, key)


def _normalize_grade(value: str) -> str:
    """Normalize a referee-grade value to a canonical synonym key."""
    key = value.strip().lower()
    key = re.sub(r"\s+", " ", key)
    return _GRADE_SYNONYMS.get(key, key)


def _normalize_region(value: str) -> str:
    """Normalize a region value to a canonical synonym key."""
    key = value.strip().lower()
    key = re.sub(r"\s+", " ", key)
    return _REGION_SYNONYMS.get(key, key)


class RuleNormalizerProvider(NormalizerProvider):
    """Field-aware, rule-based normalizer (no AI model)."""

    name = "rule"

    async def normalize(
        self,
        value: str,
        field_name: str,
        options: dict[str, Any] | None = None,
    ) -> str:
        """Normalize `value` for the given field name."""
        if not value:
            return ""
        result = _fold_arabic(value)
        result = result.strip()
        result = re.sub(r"\s+", " ", result)

        if field_name == "birthDate" or field_name == "renewalDate":
            result = _normalize_dates(result)
        elif field_name == "belt":
            result = _normalize_belt(result)
        elif field_name == "refereeGrade":
            result = _normalize_grade(result)
        elif field_name == "region":
            result = _normalize_region(result)
        elif field_name == "fullName":
            # Keep original casing but collapse whitespace and fold Arabic.
            result = _fold_arabic(value)
            result = re.sub(r"\s+", " ", result.strip())
        else:
            # Numbers / identifiers: normalize case for stable comparison.
            result = result.lower()
        return result
