"""Hybrid rule-based field extraction provider (Phase 2.3).

Implements `FieldExtractionProvider` using a hybrid strategy that is robust to
OCR variation:

1. **Label-based (preferred)** — match a known label (e.g. "File Number",
   "رقم الملف", "Name") and take the value that follows it.
2. **Regex fallback** — match a field-specific pattern (e.g. a file-number
   pattern, a date pattern) anywhere in the text.
3. **Positional fallback** — if a field is still missing, use a heuristic
   positional rule (e.g. the first line that looks like a name).

This is a temporary, classical provider (no AI model). It can be replaced later
by an NER / layout model behind the same interface without changing the
pipeline.
"""

from __future__ import annotations

import re
from typing import Any

from providers.base import FieldExtractionProvider

# Canonical field names (see dto.enums.FieldName).
_FIELDS = [
    "fileNumber",
    "fullName",
    "birthDate",
    "belt",
    "refereeGrade",
    "region",
    "cardSeason",
    "renewalDate",
]

# Label aliases per field, in priority order. Each alias is a list of hints
# (English + Arabic) that precede the value on the same line or after a colon.
_LABELS: dict[str, list[str]] = {
    "fileNumber": [
        "file number",
        "file no",
        "رقم الملف",
        "رقم الملف:",
        "no.",
        "number",
    ],
    "fullName": [
        "name",
        "full name",
        "الاسم",
        "الاسم الكامل",
        "اسم",
    ],
    "birthDate": [
        "birth date",
        "date of birth",
        "dob",
        "تاريخ الميلاد",
        "تاريخ الازدياد",
    ],
    "belt": [
        "belt",
        "grade",
        "dan",
        "الحزام",
        "الدرجة",
    ],
    "refereeGrade": [
        "referee grade",
        "referee",
        "درجة الحكم",
        "الحكم",
    ],
    "region": [
        "region",
        "area",
        "zone",
        "المحافظة",
        "المنطقة",
        "الجهة",
    ],
    "cardSeason": [
        "season",
        "card season",
        "الموسم",
        "موسم الكارت",
    ],
    "renewalDate": [
        "renewal date",
        "issue date",
        "renewal",
        "تاريخ التجديد",
        "تاريخ الاصدار",
    ],
}

# Regex patterns per field (fallback). Compiled once.
_PATTERNS: dict[str, re.Pattern[str]] = {
    "fileNumber": re.compile(
        r"(?i)(?:file\s*(?:number|no\.?)|رقم\s*الملف)\s*[:#-]?\s*([A-Za-z0-9\-/]+)"
    ),
    "birthDate": re.compile(
        r"\b(\d{1,4}[/\-.]\d{1,2}[/\-.]\d{1,4}|\d{1,2}[/\-.]\d{1,2}[/\-.]\d{4})\b"
    ),
    "belt": re.compile(
        r"(?i)(\d+\s*dan|dan\s*\d+|الدان\s*\d+|\d+\s*دان|[0-9]\s*دا\u0646)"
    ),
    "cardSeason": re.compile(r"(?i)(20\d{2}\s*[-/]\s*20\d{2}|\d{4}\s*[-/]\s*\d{4})"),
    "refereeGrade": re.compile(
        r"(?i)(national|international|regional|continental|وطنية|دولية|إقليمية)"
    ),
}


def _clean(value: str) -> str:
    """Strip label prefixes and stray punctuation from an extracted value."""
    value = value.strip()
    # Remove a trailing colon/comma and collapse whitespace.
    value = re.sub(r"[\s:]+$", "", value)
    value = re.sub(r"\s+", " ", value)
    return value


def _extract_label(raw_text: str, field: str, aliases: list[str]) -> str | None:
    """Prefer label-based extraction: find the label and read forward."""
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    for line in lines:
        low = line.lower()
        for alias in aliases:
            idx = low.find(alias.lower())
            if idx < 0:
                continue
            after = line[idx + len(alias):]
            after = after.strip()
            if after.startswith(":") or after.startswith("-"):
                after = after[1:].strip()
            if after:
                return _clean(after)
    return None


def _extract_regex(raw_text: str, field: str, pattern: re.Pattern[str]) -> str | None:
    """Regex fallback: search the whole text for a field-specific pattern."""
    m = pattern.search(raw_text)
    if m:
        return _clean(m.group(1) if m.lastindex else m.group(0))
    return None


def _extract_positional(raw_text: str, field: str) -> str | None:
    """Positional fallback: heuristics when no label or pattern matched."""
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    if not lines:
        return None
    if field == "fullName":
        # First non-empty line without a label is likely the name.
        for line in lines:
            if _looks_like_label(line):
                continue
            if len(line.split()) >= 2:
                return _clean(line)
    if field == "region":
        # Often the last line on the card.
        for line in reversed(lines):
            if _looks_like_label(line):
                continue
            if re.search(r"[\u0600-\u06FF]", line):
                return _clean(line)
    return None


def _looks_like_label(line: str) -> bool:
    """Heuristic: a line that is mostly a known label (skip as a value)."""
    low = line.lower()
    for aliases in _LABELS.values():
        for alias in aliases:
            if low.startswith(alias.lower()):
                return True
    return False


class RegexFieldExtractionProvider(FieldExtractionProvider):
    """Hybrid (label → regex → positional) rule-based field extractor."""

    name = "regex"

    async def extract(
        self, raw_text: str, options: dict[str, Any] | None = None
    ) -> dict[str, str]:
        """Extract the 8 canonical fields from raw OCR text."""
        if not raw_text:
            return {}
        result: dict[str, str] = {}
        for field in _FIELDS:
            aliases = _LABELS.get(field, [])
            pattern = _PATTERNS.get(field)
            value = _extract_label(raw_text, field, aliases)
            if value is None and pattern is not None:
                value = _extract_regex(raw_text, field, pattern)
            if value is None:
                value = _extract_positional(raw_text, field)
            if value:
                result[field] = value
        return result
