"""Dependency injection container (composition root).

A small, explicit IoC container that builds the concrete provider instances,
pipeline steps, pipeline, services and presenter from the validated settings.
Nothing in the domain or API layer constructs its dependencies directly; they
receive them via constructor injection, which keeps them decoupled and testable.

Real providers (Tesseract, PyTorch, TensorFlow, ONNX, HuggingFace) are added
here as new registered factories — the rest of the app does not change.
"""

from __future__ import annotations

from config.settings import Settings
from pipelines.pipeline import VerificationPipeline
from pipelines.steps import (
    ConfidenceCalculationStep,
    DecisionGenerationStep,
    DocumentUnderstandingStep,
    FieldExtractionStep,
    FieldNormalizationStep,
    ImagePreprocessingStep,
    ImageValidationStep,
    SemanticMatchingStep,
)
from providers.base import (
    DocumentIntelligenceProvider,
    FieldExtractionProvider,
    ImageValidationProvider,
    NormalizerProvider,
    OcrProvider,
    SemanticMatcherProvider,
    VerificationMatcherProvider,
)
from providers.normalizer import RuleNormalizerProvider
from providers.opencv_document_intelligence import EasyOCRDocumentIntelligenceProvider
from providers.opencv_validation import OpenCVImageValidationProvider
from providers.placeholder import (
    PlaceholderDocumentIntelligenceProvider,
    PlaceholderFieldExtractionProvider,
    PlaceholderImageValidationProvider,
    PlaceholderModelProvider,
    PlaceholderNormalizer,
    PlaceholderOcrProvider,
    PlaceholderSemanticMatcher,
    PlaceholderVerificationMatcherProvider,
)
from providers.regex_extraction import RegexFieldExtractionProvider
from providers.rule_verification import RuleVerificationMatcherProvider
from services.confidence_service import ConfidenceService, ConfidenceServiceImpl
from services.decision_service import DecisionService, DecisionServiceImpl
from services.presenter import ReportPresenter
from services.verification_service import VerificationService, VerificationServiceImpl


class Container:
    """Holds the resolved dependencies for the application."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

        # --- Providers ---
        self.image_validation_provider: ImageValidationProvider = (
            self._build_image_validation_provider()
        )
        self.document_intelligence_provider: DocumentIntelligenceProvider = (
            self._build_document_intelligence_provider()
        )
        self.ocr_provider: OcrProvider = self._build_ocr_provider()
        self.semantic_matcher: SemanticMatcherProvider = self._build_semantic_matcher()
        self.normalizer: NormalizerProvider = self._build_normalizer()
        self.field_extraction_provider: FieldExtractionProvider = (
            self._build_field_extraction_provider()
        )
        self.verification_matcher: VerificationMatcherProvider = (
            self._build_verification_matcher_provider()
        )
        self.model_provider = PlaceholderModelProvider()

        # --- Pipeline steps (validation first, then the 7-step order) ---
        self._steps = [
            ImageValidationStep(self.image_validation_provider),
            ImagePreprocessingStep(),
            DocumentUnderstandingStep(self.document_intelligence_provider),
            FieldExtractionStep(self.field_extraction_provider),
            FieldNormalizationStep(self.normalizer),
            SemanticMatchingStep(self.verification_matcher),
            ConfidenceCalculationStep(
                field_weights={
                    "fileNumber": settings.weight_file_number,
                    "fullName": settings.weight_full_name,
                    "birthDate": settings.weight_birth_date,
                    "belt": settings.weight_belt,
                    "refereeGrade": settings.weight_referee_grade,
                    "region": settings.weight_region,
                }
            ),
            DecisionGenerationStep(
                pass_threshold=settings.decision_pass_threshold,
                review_threshold=settings.decision_review_threshold,
            ),
        ]
        self.pipeline = VerificationPipeline(self._steps)

        # --- Services ---
        self.presenter = ReportPresenter()
        self.confidence_service: ConfidenceService = ConfidenceServiceImpl()
        self.decision_service: DecisionService = DecisionServiceImpl(
            pass_threshold=settings.decision_pass_threshold,
            review_threshold=settings.decision_review_threshold,
        )
        self.verification_service: VerificationService = VerificationServiceImpl(
            pipeline=self.pipeline,
            presenter=self.presenter,
        )

    # --- Provider factory hooks (future real providers plug in here) ---
    def _build_image_validation_provider(self) -> ImageValidationProvider:
        if self.settings.image_validation_provider == "opencv":
            return OpenCVImageValidationProvider(
                min_width=self.settings.validation_min_width,
                min_height=self.settings.validation_min_height,
                min_blur=self.settings.validation_min_blur,
                max_blur=self.settings.validation_max_blur,
                min_brightness=self.settings.validation_min_brightness,
                max_brightness=self.settings.validation_max_brightness,
                min_contrast=self.settings.validation_min_contrast,
                max_noise=self.settings.validation_max_noise,
            )
        return PlaceholderImageValidationProvider()

    def _build_ocr_provider(self) -> OcrProvider:
        return PlaceholderOcrProvider()

    def _build_document_intelligence_provider(self) -> DocumentIntelligenceProvider:
        if self.settings.document_intelligence_provider == "easyocr":
            return EasyOCRDocumentIntelligenceProvider()
        return PlaceholderDocumentIntelligenceProvider()

    def _build_field_extraction_provider(self) -> FieldExtractionProvider:
        if self.settings.field_extraction_provider == "regex":
            return RegexFieldExtractionProvider()
        return PlaceholderFieldExtractionProvider()

    def _build_verification_matcher_provider(self) -> VerificationMatcherProvider:
        if self.settings.verification_matcher_provider == "rule":
            return RuleVerificationMatcherProvider()
        return PlaceholderVerificationMatcherProvider()

    def _build_semantic_matcher(self) -> SemanticMatcherProvider:
        return PlaceholderSemanticMatcher()

    def _build_normalizer(self) -> NormalizerProvider:
        if self.settings.normalizer_provider == "rule":
            return RuleNormalizerProvider()
        return PlaceholderNormalizer()

    def provider_summary(self) -> dict[str, str]:
        return {
            "image_validation": self.image_validation_provider.name,
            "document_intelligence": self.document_intelligence_provider.name,
            "field_extraction": self.field_extraction_provider.name,
            "verification_matcher": self.verification_matcher.name,
            "ocr": self.ocr_provider.name,
            "semantic_matcher": self.semantic_matcher.name,
            "normalizer": self.normalizer.name,
            "model": self.model_provider.name,
        }
