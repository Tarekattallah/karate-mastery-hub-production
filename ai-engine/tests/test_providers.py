"""Unit tests for the Phase 2.3–2.5 rule-based providers.

Covers the field-extraction (`RegexFieldExtractionProvider`), normalization
(`RuleNormalizerProvider`) and verification-matching (`RuleVerificationMatcherProvider`)
providers. These are pure, deterministic, rule-based providers (no AI model), so
they are tested directly without network or model downloads.
"""

from __future__ import annotations

import pytest

from providers.normalizer import RuleNormalizerProvider
from providers.regex_extraction import RegexFieldExtractionProvider
from providers.rule_verification import RuleVerificationMatcherProvider


# ---------------------------------------------------------------------------
# RuleVerificationMatcherProvider
# ---------------------------------------------------------------------------
@pytest.fixture
def matcher() -> RuleVerificationMatcherProvider:
    return RuleVerificationMatcherProvider()


@pytest.mark.asyncio
async def test_matcher_exact_match(matcher: RuleVerificationMatcherProvider) -> None:
    comp = await matcher.compare("Tareq", "Tareq", "fullName")
    assert comp.matched is True
    assert comp.similarity == 100.0
    assert comp.confidence == 100.0


@pytest.mark.asyncio
async def test_matcher_normalized_match(matcher: RuleVerificationMatcherProvider) -> None:
    comp = await matcher.compare("Ahmed", "  ahmed  ", "fullName")
    assert comp.matched is True
    assert comp.similarity == 100.0
    assert comp.confidence == 95.0


@pytest.mark.asyncio
async def test_matcher_similarity_match(matcher: RuleVerificationMatcherProvider) -> None:
    # High similarity (only one char differs) should meet the name threshold.
    comp = await matcher.compare("Tareq", "Taraq", "fullName")
    assert comp.matched is True
    assert comp.confidence >= 70.0


@pytest.mark.asyncio
async def test_matcher_mismatch(matcher: RuleVerificationMatcherProvider) -> None:
    comp = await matcher.compare("12345", "99999", "fileNumber")
    assert comp.matched is False
    assert comp.confidence < 85.0


@pytest.mark.asyncio
async def test_matcher_missing_detected(matcher: RuleVerificationMatcherProvider) -> None:
    comp = await matcher.compare("12345", "", "fileNumber")
    assert comp.matched is False
    assert comp.similarity == 0.0
    assert comp.notes != []


@pytest.mark.asyncio
async def test_matcher_missing_entered(matcher: RuleVerificationMatcherProvider) -> None:
    comp = await matcher.compare("", "12345", "fileNumber")
    assert comp.matched is False
    assert comp.confidence == 0.0


@pytest.mark.asyncio
async def test_matcher_critical_field_note(matcher: RuleVerificationMatcherProvider) -> None:
    comp = await matcher.compare("10000", "20000", "fileNumber")
    assert comp.matched is False
    assert any("critical" in n for n in comp.notes)


# ---------------------------------------------------------------------------
# RuleNormalizerProvider
# ---------------------------------------------------------------------------
@pytest.fixture
def normalizer() -> RuleNormalizerProvider:
    return RuleNormalizerProvider()


@pytest.mark.asyncio
async def test_normalizer_date(normalizer: RuleNormalizerProvider) -> None:
    assert await normalizer.normalize("01/02/1990", "birthDate") == "1990-02-01"
    assert await normalizer.normalize("1990-01-31", "birthDate") == "1990-01-31"


@pytest.mark.asyncio
async def test_normalizer_belt_synonym(normalizer: RuleNormalizerProvider) -> None:
    assert await normalizer.normalize("Second Dan", "belt") == "2 dan"
    assert await normalizer.normalize("دان 2", "belt") == "2 dan"


@pytest.mark.asyncio
async def test_normalizer_grade_synonym(normalizer: RuleNormalizerProvider) -> None:
    assert await normalizer.normalize("International", "refereeGrade") == "international"
    assert await normalizer.normalize("دولية", "refereeGrade") == "international"


@pytest.mark.asyncio
async def test_normalizer_region_synonym(normalizer: RuleNormalizerProvider) -> None:
    assert await normalizer.normalize("القاهرة", "region") == "cairo"


@pytest.mark.asyncio
async def test_normalizer_arabic_folding(normalizer: RuleNormalizerProvider) -> None:
    assert await normalizer.normalize("إحمد", "fullName") == "احمد"


@pytest.mark.asyncio
async def test_normalizer_whitespace(normalizer: RuleNormalizerProvider) -> None:
    assert await normalizer.normalize("  Tareq   Mohamed  ", "fullName") == "Tareq Mohamed"


@pytest.mark.asyncio
async def test_normalizer_empty(normalizer: RuleNormalizerProvider) -> None:
    assert await normalizer.normalize("", "fullName") == ""


# ---------------------------------------------------------------------------
# RegexFieldExtractionProvider
# ---------------------------------------------------------------------------
@pytest.fixture
def extractor() -> RegexFieldExtractionProvider:
    return RegexFieldExtractionProvider()


@pytest.mark.asyncio
async def test_extract_label_based(extractor: RegexFieldExtractionProvider) -> None:
    text = "File Number: 12345\nName: Tareq Mohamed\nBirth Date: 01/02/1990"
    result = await extractor.extract(text)
    assert result["fileNumber"] == "12345"
    assert result["fullName"] == "Tareq Mohamed"
    assert result["birthDate"] == "01/02/1990"


@pytest.mark.asyncio
async def test_extract_arabic_label(extractor: RegexFieldExtractionProvider) -> None:
    text = "رقم الملف: 55555\nالاسم: أحمد علي"
    result = await extractor.extract(text)
    assert result["fileNumber"] == "55555"
    assert result["fullName"] == "أحمد علي"


@pytest.mark.asyncio
async def test_extract_regex_fallback(extractor: RegexFieldExtractionProvider) -> None:
    text = "some text 20/03/2025 more text 12345-678"
    result = await extractor.extract(text)
    assert result["birthDate"] == "20/03/2025"


@pytest.mark.asyncio
async def test_extract_empty_text(extractor: RegexFieldExtractionProvider) -> None:
    result = await extractor.extract("")
    assert result == {}


@pytest.mark.asyncio
async def test_extract_belt_pattern(extractor: RegexFieldExtractionProvider) -> None:
    text = "Belt: 2 Dan\nSeason: 2025-2026"
    result = await extractor.extract(text)
    assert result["belt"] == "2 Dan"
    assert result["cardSeason"] == "2025-2026"
