"""The verification pipeline orchestrator.

Runs the 7 configured steps in order over a shared PipelineContext and times
the whole pipeline. The step list is injected, so different pipelines (or
provider configurations) can be assembled without changing this class.
"""

from __future__ import annotations

import time
from collections.abc import Sequence

from pipelines.context import PipelineContext
from pipelines.steps import PipelineStep


class VerificationPipeline:
    """Executes an ordered sequence of pipeline steps."""

    def __init__(self, steps: Sequence[PipelineStep]) -> None:
        if not steps:
            raise ValueError("A verification pipeline requires at least one step")
        self._steps = list(steps)

    @property
    def step_names(self) -> list[str]:
        return [s.name for s in self._steps]

    async def run(self, ctx: PipelineContext) -> PipelineContext:
        """Run the pipeline over the context and return it (mutated in place).

        If a step sets `ctx.stop` (e.g. image validation fails BEFORE OCR), the
        pipeline short-circuits and does not run the remaining steps.
        """
        ctx.started_at_ms = int(time.time() * 1000)
        for step in self._steps:
            await step.run(ctx)
            if ctx.stop:
                break
        ctx.report.processing_time_ms = int(time.time() * 1000) - ctx.started_at_ms
        return ctx
