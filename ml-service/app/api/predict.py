"""
Prediction API Router.

POST /predict/{crop} — validate then classify an uploaded leaf image.

Authentication has been fully removed from FarmEasy: the endpoint is open.
The app carries no user identity, so no token verification exists here.

Guarantees (spec §3):
- The disease classifier is only invoked AFTER validation succeeds.
- Rejections always carry an actionable, user-safe message.
- A missing/incompatible checkpoint yields 503 — never a fake prediction.
"""

from fastapi import APIRouter, UploadFile, File, HTTPException
from app.schemas.prediction import PredictionResponse
from app.services.inference import inference_service, ModelUnavailableError, SUPPORTED_CROPS
from app.services.validation import ValidationError
from app.config import settings

router = APIRouter(prefix="/predict", tags=["Prediction"])


async def _read_upload(file: UploadFile) -> bytes:
    """Validate content-type and read file bytes with size limits."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image (JPEG/PNG).")

    try:
        if file.size is not None and file.size > settings.max_upload_size:
            raise HTTPException(
                status_code=413,
                detail=(
                    "Upload payload size exceeds maximum limit of "
                    f"{settings.max_upload_size // (1024 * 1024)}MB."
                ),
            )

        contents = b""
        chunk_size = 1024 * 1024  # 1MB chunks
        while True:
            chunk = await file.read(chunk_size)
            if not chunk:
                break
            contents += chunk
            if len(contents) > settings.max_upload_size:
                raise HTTPException(
                    status_code=413,
                    detail=(
                        "Upload payload size exceeds maximum limit of "
                        f"{settings.max_upload_size // (1024 * 1024)}MB."
                    ),
                )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=500, detail="Error reading the file.")

    return contents


@router.post("/{crop}", response_model=PredictionResponse)
async def predict_disease_for_crop(crop: str, file: UploadFile = File(...)):
    """
    Receive a crop/leaf image and return a disease prediction for the crop.
    Supported crops: tomato.
    """
    crop_lower = crop.lower()
    if crop_lower not in SUPPORTED_CROPS:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Crop '{crop}' is not supported. "
                f"Supported crops: {', '.join(SUPPORTED_CROPS)}."
            ),
        )

    contents = await _read_upload(file)

    try:
        return await inference_service.predict_image(contents, crop_lower)
    except ValidationError as ve:
        # Validation failure — the classifier was NEVER run.
        raise HTTPException(status_code=400, detail=str(ve))
    except ModelUnavailableError as mue:
        # Checkpoint missing/incompatible — fail loudly, never fabricate.
        raise HTTPException(
            status_code=503,
            detail="Disease model is temporarily unavailable. Please try again later.",
        )
    except ValueError as ve:
        # OOD gates / bad crop input.
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception:
        # Hide internal stack traces from users.
        raise HTTPException(status_code=500, detail="Internal ML processing error.")


@router.post("", response_model=PredictionResponse)
async def predict_disease_legacy(file: UploadFile = File(...)):
    """Legacy endpoint. Clients should migrate to POST /predict/{crop}."""
    raise HTTPException(
        status_code=400,
        detail="Please specify a crop: POST /predict/tomato.",
    )
