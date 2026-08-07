"""Domain model package.

These are the internal, engine-facing domain objects. They carry the semantic
state produced and consumed by the pipeline and services. They are NOT the
same as the DTOs: DTOs are the network contract; domain models are the internal
representation that can evolve independently behind the API boundary.
"""

from models.document_intelligence import BoundingBox, DocumentIntelligenceReport
from models.extracted_field import ExtractedField, FieldSource
from models.field_comparison import FieldComparison
from models.image_validation import ImageValidationReport
from models.referee_card import CardField, RefereeCard
from models.verification_report import VerificationReport

__all__ = [
    "RefereeCard",
    "CardField",
    "ExtractedField",
    "FieldSource",
    "ImageValidationReport",
    "DocumentIntelligenceReport",
    "BoundingBox",
    "FieldComparison",
    "VerificationReport",
]
