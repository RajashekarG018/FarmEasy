from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.schemas.prediction import PredictionResponse
from app.services.inference import inference_service, SUPPORTED_CROPS
from app.config import settings
import hmac
import hashlib
import base64
import json
import time

router = APIRouter(prefix="/predict", tags=["Prediction"])

security = HTTPBearer(auto_error=False)

def base64url_decode(input_str: str) -> bytes:
    # Add padding if needed
    rem = len(input_str) % 4
    if rem > 0:
        input_str += "=" * (4 - rem)
    # base64url uses '-' instead of '+' and '_' instead of '/'
    return base64.urlsafe_b64decode(input_str)

def verify_jwt_token(token: str, secret: str) -> dict | None:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        header_b64, payload_b64, signature_b64 = parts
        
        # Verify signature if secret is configured
        if secret:
            msg = f"{header_b64}.{payload_b64}".encode("utf-8")
            key = secret.encode("utf-8")
            sig = base64url_decode(signature_b64)
            expected_sig = hmac.new(key, msg, hashlib.sha256).digest()
            if not hmac.compare_digest(sig, expected_sig):
                return None
        
        payload_bytes = base64url_decode(payload_b64)
        payload = json.loads(payload_bytes.decode("utf-8"))
        
        # Check expiration claim if present
        if "exp" in payload and payload["exp"] < time.time():
            return None
            
        return payload
    except Exception:
        return None

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    if not settings.require_auth:
        return {"sub": "anonymous"}
        
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=401,
            detail="Missing or invalid authentication token."
        )
        
    token = credentials.credentials
    user_data = verify_jwt_token(token, settings.supabase_jwt_secret)
    if not user_data:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token."
        )
        
    return user_data


async def _read_upload(file: UploadFile) -> bytes:
    """Validate content-type and read file bytes with size limits."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image (JPEG/PNG).")

    try:
        if file.size is not None and file.size > settings.max_upload_size:
            raise HTTPException(
                status_code=413,
                detail=f"Upload payload size exceeds maximum limit of {settings.max_upload_size // (1024 * 1024)}MB."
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
                    detail=f"Upload payload size exceeds maximum limit of {settings.max_upload_size // (1024 * 1024)}MB."
                )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=500, detail="Error reading the file.")

    return contents


@router.post("/{crop}", response_model=PredictionResponse)
async def predict_disease_for_crop(
    crop: str,
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    """
    Receive a crop/leaf image and return a disease prediction for the specified crop.
    Supported crops: tomato, paddy.
    """
    crop_lower = crop.lower()
    if crop_lower not in SUPPORTED_CROPS:
        raise HTTPException(
            status_code=404,
            detail=f"Crop '{crop}' is not supported. Supported crops: {', '.join(SUPPORTED_CROPS)}."
        )

    contents = await _read_upload(file)

    try:
        prediction = await inference_service.predict_image(contents, crop_lower)
        return prediction
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception:
        # Hide internal stack traces as per SECURITY.md
        raise HTTPException(status_code=500, detail="Internal ML processing error.")


@router.post("", response_model=PredictionResponse)
async def predict_disease_legacy(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    """
    Legacy endpoint kept for backward compatibility.
    Clients should migrate to POST /predict/{crop}.
    """
    raise HTTPException(
        status_code=400,
        detail="Please specify a crop: POST /predict/tomato or /predict/paddy."
    )
