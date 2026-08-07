"""Domain model for a referee ID card image fed to the verification pipeline."""

from __future__ import annotations

from typing import Any


class CardField:
    """A single semantic field (e.g. fullName) with its extracted value."""

    __slots__ = ("name", "value", "confidence", "source")

    def __init__(
        self,
        name: str,
        value: str,
        confidence: float = 0.0,
        source: str = "unknown",
    ) -> None:
        self.name = name
        self.value = value
        self.confidence = confidence
        self.source = source

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "value": self.value,
            "confidence": self.confidence,
            "source": self.source,
        }


class RefereeCard:
    """The normalized representation of an uploaded referee ID card.

    `image_bytes` holds the raw uploaded image for providers that need it;
    `raw_text` is the OCR/understanding output text; `fields` is the extracted
    semantic field set produced by the extraction step.
    """

    __slots__ = ("image_bytes", "raw_text", "fields")

    def __init__(self, image_bytes: bytes | None = None) -> None:
        self.image_bytes = image_bytes
        self.raw_text: str = ""
        self.fields: dict[str, CardField] = {}

    def add_field(self, field: CardField) -> None:
        self.fields[field.name] = field

    def get_field(self, name: str) -> CardField | None:
        return self.fields.get(name)
