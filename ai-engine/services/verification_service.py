"""Verification service — the main use-case orchestrator."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from dto.requests import RegistrationData
from dto.verify import VerifyCardResponsePayload
from pipelines.context import PipelineContext
from pipelines.pipeline import VerificationPipeline
from services.presenter import ReportPresenter


class VerificationService(ABC):
    """Executes the full card-verification workflow."""

    @abstractmethod
    async def verify_card(
        self,
        image_bytes: bytes,
        registration_data: RegistrationData,
        options: dict[str, Any] | None = None,
    ) -> VerifyCardResponsePayload:
        """Run the pipeline and return the structured verification report."""
        raise NotImplementedError


class VerificationServiceImpl(VerificationService):
    """Concrete implementation that threads the pipeline and maps its result."""

    def __init__(
        self,
        pipeline: VerificationPipeline,
        presenter: ReportPresenter,
    ) -> None:
        self._pipeline = pipeline
        self._presenter = presenter

    async def verify_card(
        self,
        image_bytes: bytes,
        registration_data: RegistrationData,
        options: dict[str, Any] | None = None,
    ) -> VerifyCardResponsePayload:
        ctx = PipelineContext(
            image_bytes=image_bytes,
            registration_data=registration_data,
            options=options or {},
        )
        await self._pipeline.run(ctx)
        return self._presenter.to_dto(ctx.report)
