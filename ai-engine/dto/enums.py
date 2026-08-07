"""Shared enums for the AI Verification Engine API contracts."""

from enum import StrEnum


class Decision(StrEnum):
    """The overall engine decision for a verification request."""

    PASS = "PASS"
    REVIEW = "REVIEW"
    FAIL = "FAIL"


class VerificationStatus(StrEnum):
    """Lifecycle status of a verification request as reported by the engine."""

    QUEUED = "QUEUED"
    PROCESSING = "PROCESSING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


class FieldName(StrEnum):
    """The canonical set of referee-card fields the engine understands.

    These field names form the stable contract shared with the website. The
    website maps its own user-profile fields to these names before sending a
    verification request, and reads detected/matched values back from them.
    """

    FULL_NAME = "fullName"
    FILE_NUMBER = "fileNumber"
    BIRTH_DATE = "birthDate"
    BELT = "belt"
    REFEREE_GRADE = "refereeGrade"
    REGION = "region"
    CARD_SEASON = "cardSeason"
    RENEWAL_DATE = "renewalDate"
