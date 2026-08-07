"""Centralised, validated application configuration.

The engine is configured exclusively through environment variables. Every value
is validated against a Pydantic schema at startup so misconfiguration fails
fast instead of surfacing as a runtime error deep inside a provider.

Architecture note: the settings are a stable seam between infrastructure and
domain. Providers and services read their options from here, and the DI
container (app/container.py) builds the concrete objects from these settings.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, ValidationInfo, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

Environment = Literal["development", "production", "test"]

ProviderName = Literal[
    "placeholder",
    "opencv",
    "easyocr",
    "regex",
    "rule",
    "tesseract",
    "pytorch",
    "tensorflow",
    "onnx",
    "huggingface",
]


class Settings(BaseSettings):
    """Runtime configuration for the AI Verification Engine."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- Service ---
    host: str = Field(default="0.0.0.0", alias="AI_ENGINE_HOST")
    port: int = Field(default=8000, alias="AI_ENGINE_PORT", ge=1, le=65535)
    environment: Environment = Field(default="development", alias="AI_ENGINE_ENV")
    log_level: str = Field(default="INFO", alias="AI_ENGINE_LOG_LEVEL")

    # --- Security ---
    api_key: str = Field(default="change-me", alias="AI_API_KEY")
    cors_origins: list[str] = Field(
        default_factory=lambda: ["http://localhost:5173"], alias="AI_CORS_ORIGINS"
    )

    # --- Upload / image limits ---
    max_upload_mb: int = Field(default=10, alias="AI_MAX_UPLOAD_MB", gt=0)
    max_image_dimension: int = Field(default=4096, alias="AI_MAX_IMAGE_DIMENSION", gt=0)

    # --- Provider selection ---
    image_validation_provider: ProviderName = Field(
        default="opencv", alias="AI_IMAGE_VALIDATION_PROVIDER"
    )
    document_intelligence_provider: ProviderName = Field(
        default="easyocr", alias="AI_DOCUMENT_INTELLIGENCE_PROVIDER"
    )
    ocr_provider: ProviderName = Field(default="placeholder", alias="AI_OCR_PROVIDER")
    semantic_matcher_provider: ProviderName = Field(
        default="placeholder", alias="AI_SEMANTIC_MATCHER_PROVIDER"
    )
    normalizer_provider: ProviderName = Field(
        default="rule", alias="AI_NORMALIZER_PROVIDER"
    )
    field_extraction_provider: ProviderName = Field(
        default="regex", alias="AI_FIELD_EXTRACTION_PROVIDER"
    )
    verification_matcher_provider: ProviderName = Field(
        default="rule", alias="AI_VERIFICATION_MATCHER_PROVIDER"
    )
    model_provider: ProviderName = Field(default="placeholder", alias="AI_MODEL_PROVIDER")

    # --- Field weights for weighted confidence (Phase 2.4) ---
    # Sum to 100. Consumed by ConfidenceService; not hardcoded in the service.
    weight_file_number: float = Field(default=40.0, alias="FILE_NUMBER_WEIGHT", ge=0.0, le=100.0)
    weight_full_name: float = Field(default=25.0, alias="FULL_NAME_WEIGHT", ge=0.0, le=100.0)
    weight_birth_date: float = Field(default=15.0, alias="BIRTH_DATE_WEIGHT", ge=0.0, le=100.0)
    weight_belt: float = Field(default=10.0, alias="BELT_WEIGHT", ge=0.0, le=100.0)
    weight_referee_grade: float = Field(
        default=5.0, alias="REFEREE_GRADE_WEIGHT", ge=0.0, le=100.0
    )
    weight_region: float = Field(default=5.0, alias="REGION_WEIGHT", ge=0.0, le=100.0)

    # --- Image-validation thresholds (Phase 2.1) ---
    validation_min_width: int = Field(default=400, alias="AI_VALIDATION_MIN_WIDTH", gt=0)
    validation_min_height: int = Field(default=300, alias="AI_VALIDATION_MIN_HEIGHT", gt=0)
    validation_min_blur: float = Field(default=60.0, alias="AI_VALIDATION_MIN_BLUR", ge=0.0)
    validation_max_blur: float = Field(default=5000.0, alias="AI_VALIDATION_MAX_BLUR", ge=0.0)
    validation_min_brightness: float = Field(
        default=20.0, alias="AI_VALIDATION_MIN_BRIGHTNESS", ge=0.0, le=255.0
    )
    validation_max_brightness: float = Field(
        default=235.0, alias="AI_VALIDATION_MAX_BRIGHTNESS", ge=0.0, le=255.0
    )
    validation_min_contrast: float = Field(
        default=10.0, alias="AI_VALIDATION_MIN_CONTRAST", ge=0.0
    )
    validation_max_noise: float = Field(
        default=0.60, alias="AI_VALIDATION_MAX_NOISE", ge=0.0, le=1.0
    )

    # --- Decision thresholds ---
    decision_pass_threshold: float = Field(
        default=80.0, alias="AI_DECISION_PASS_THRESHOLD", ge=0.0, le=100.0
    )
    decision_review_threshold: float = Field(
        default=60.0, alias="AI_DECISION_REVIEW_THRESHOLD", ge=0.0, le=100.0
    )

    # --- Model registry (future) ---
    model_registry_path: str = Field(
        default="./models/registry.json", alias="AI_MODEL_REGISTRY_PATH"
    )

    # --- Validation ---
    @field_validator("api_key")
    @classmethod
    def _api_key_not_default(cls, value: str) -> str:
        if value == "change-me":
            raise ValueError("AI_API_KEY must be set to a non-default value")
        return value

    @field_validator("decision_pass_threshold")
    @classmethod
    def _thresholds_ordered(cls, value: float, info: ValidationInfo) -> float:
        review = info.data.get("decision_review_threshold")
        if review is not None and value <= review:
            raise ValueError("AI_DECISION_PASS_THRESHOLD must be greater than review threshold")
        return value


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached, validated Settings instance (singleton)."""
    return Settings()
