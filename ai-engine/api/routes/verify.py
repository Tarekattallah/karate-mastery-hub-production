"""Verify-card endpoint — the primary AI Engine API."""

from __future__ import annotations

import json

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from dto.requests import RegistrationData
from dto.verify import VerifyCardResponsePayload
from services.verification_service import VerificationService

router = APIRouter(tags=["verify"])

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB, mirrored from settings


@router.post("/verify-card", response_model=VerifyCardResponsePayload)
async def verify_card(
    request: Request,
    image: UploadFile = File(...),  # noqa: B008
    registrationData: str = Form(...),  # noqa: B008
) -> VerifyCardResponsePayload:
    """Verify a referee ID card.

    Accepts a multipart form with:
      - `image`: the uploaded referee ID card image file
      - `registrationData`: a JSON string of the user-entered fields

    Returns a structured verification report. The engine reports only — it
    never approves or rejects. Final approval is always performed by the
    website's administrators.
    """
    # Parse the registration data JSON.
    try:
        reg = RegistrationData(**json.loads(registrationData))
    except (json.JSONDecodeError, TypeError):
        raise HTTPException(
            status_code=422, detail="registrationData must be valid JSON"
        ) from None

    # Read the uploaded image with a size guard.
    payload = await image.read()
    if not payload:
        raise HTTPException(status_code=400, detail="image is empty")
    if len(payload) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="image exceeds the 10 MB limit")

    service: VerificationService = request.app.state.container.verification_service
    options = {"filename": image.filename or ""}
    return await service.verify_card(
        image_bytes=payload,
        registration_data=reg,
        options=options,
    )
