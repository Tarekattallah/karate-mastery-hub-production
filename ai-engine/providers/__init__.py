"""Providers package.

Providers are the pluggable backends behind the engine's capabilities. Every
provider is defined by an abstract interface (Protocol) in `base.py` and has a
concrete implementation registered in the DI container. This is the seam that
lets us swap OCR engines, semantic matchers, normalizers and underlying model
frameworks (PyTorch / TensorFlow / ONNX / HuggingFace) WITHOUT touching the
website or the pipeline logic.

Phase 1 ships only `placeholder` implementations that satisfy the interfaces
so the engine is runnable. Phase 2.1 adds a real OpenCV image-validation
provider (no AI model). Real implementations are added later behind the same
interfaces.
"""

from providers.base import (
    DocumentIntelligenceProvider,
    FieldExtractionProvider,
    ImageValidationProvider,
    ModelProvider,
    NormalizerProvider,
    OcrProvider,
    ProviderRegistry,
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

__all__ = [
    "ImageValidationProvider",
    "OcrProvider",
    "DocumentIntelligenceProvider",
    "SemanticMatcherProvider",
    "NormalizerProvider",
    "FieldExtractionProvider",
    "VerificationMatcherProvider",
    "ModelProvider",
    "ProviderRegistry",
    "OpenCVImageValidationProvider",
    "EasyOCRDocumentIntelligenceProvider",
    "RuleNormalizerProvider",
    "RegexFieldExtractionProvider",
    "RuleVerificationMatcherProvider",
    "PlaceholderImageValidationProvider",
    "PlaceholderOcrProvider",
    "PlaceholderDocumentIntelligenceProvider",
    "PlaceholderSemanticMatcher",
    "PlaceholderNormalizer",
    "PlaceholderFieldExtractionProvider",
    "PlaceholderVerificationMatcherProvider",
    "PlaceholderModelProvider",
]
