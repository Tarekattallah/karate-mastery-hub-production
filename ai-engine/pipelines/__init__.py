"""Pipeline package.

The verification pipeline is a deterministic sequence of steps. Each step is an
interface with a pluggable implementation, so the pipeline is configurable and
testable. The orchestrator (`pipeline.py`) runs the steps in order and threads a
shared `PipelineContext` through them.
"""

from pipelines.context import PipelineContext
from pipelines.pipeline import VerificationPipeline
from pipelines.steps import (
    ConfidenceCalculationStep,
    DecisionGenerationStep,
    DocumentUnderstandingStep,
    FieldExtractionStep,
    FieldNormalizationStep,
    ImagePreprocessingStep,
    ImageValidationStep,
    PipelineStep,
    SemanticMatchingStep,
)

__all__ = [
    "PipelineContext",
    "PipelineStep",
    "ImageValidationStep",
    "ImagePreprocessingStep",
    "DocumentUnderstandingStep",
    "FieldExtractionStep",
    "FieldNormalizationStep",
    "SemanticMatchingStep",
    "ConfidenceCalculationStep",
    "DecisionGenerationStep",
    "VerificationPipeline",
]
