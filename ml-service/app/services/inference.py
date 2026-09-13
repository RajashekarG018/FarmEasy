import json
import io
import asyncio
from pathlib import Path
from typing import Dict

import torch
import torch.nn.functional as F
from torchvision import transforms
from PIL import Image

from app.schemas.prediction import PredictionResponse

# ─── Constants ─────────────────────────────────────────────────────────────────
MODELS_DIR = Path(__file__).resolve().parent.parent / "models"

# ImageNet normalisation (must match training preprocessing)
IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]

# Confidence thresholds per ML_SPEC.md
HIGH_THRESHOLD = 0.80
MEDIUM_THRESHOLD = 0.50

SUPPORTED_CROPS = ("tomato", "paddy")

# Preprocessing transform — resize to 224x224, convert to tensor, normalise
_preprocess = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
])

LOW_CONFIDENCE_ADVICE = (
    "The model is not highly confident about this prediction. "
    "Please try retaking the photo with better lighting and a clearer view "
    "of the affected area, or consult a local agricultural expert or your "
    "nearest Krishi Vigyan Kendra (KVK) advisor for a professional diagnosis."
)


# ─── Service ──────────────────────────────────────────────────────────────────

class InferenceService:
    """Loads TorchScript models for supported crops and runs real inference."""

    def __init__(self) -> None:
        self._models: Dict[str, torch.jit.ScriptModule] = {}
        self._classes: Dict[str, list[str]] = {}
        self._load_all_models()

    # ── private helpers ──────────────────────────────────────────────────

    def _load_all_models(self) -> None:
        for crop in SUPPORTED_CROPS:
            crop_dir = MODELS_DIR / crop.capitalize()
            model_path = crop_dir / f"{crop}_model.pt"
            classes_path = crop_dir / f"{crop}_classes.json"

            if not model_path.exists():
                raise FileNotFoundError(
                    f"Model file not found: {model_path}"
                )
            if not classes_path.exists():
                raise FileNotFoundError(
                    f"Classes file not found: {classes_path}"
                )

            self._models[crop] = torch.jit.load(
                str(model_path), map_location=torch.device("cpu")
            )
            self._models[crop].eval()

            with open(classes_path, "r", encoding="utf-8") as f:
                self._classes[crop] = json.load(f)

    @staticmethod
    def _confidence_level(confidence: float) -> str:
        if confidence >= HIGH_THRESHOLD:
            return "high"
        if confidence >= MEDIUM_THRESHOLD:
            return "medium"
        return "low"

    # ── public API ───────────────────────────────────────────────────────

    async def predict_image(
        self, image_bytes: bytes, crop: str
    ) -> PredictionResponse:
        """
        Run real TorchScript inference for *crop* on the supplied image bytes.
        """
        if crop not in self._models:
            raise ValueError(f"Unsupported crop: {crop}")

        # Validate and prepare the image
        try:
            image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except Exception as exc:
            raise ValueError(f"Invalid image file: {exc}") from exc

        input_tensor: torch.Tensor = _preprocess(image).unsqueeze(0)  # [1,3,224,224]

        # Run inference off the async event loop to keep FastAPI responsive
        model = self._models[crop]
        classes = self._classes[crop]

        def _infer() -> tuple[str, float]:
            with torch.no_grad():
                logits = model(input_tensor)
                probs = F.softmax(logits, dim=1)
                max_prob, max_idx = torch.max(probs, dim=1)
                predicted_class = classes[max_idx.item()]
                confidence = round(max_prob.item(), 4)
            return predicted_class, confidence

        disease, confidence = await asyncio.to_thread(_infer)

        level = self._confidence_level(confidence)
        advice = LOW_CONFIDENCE_ADVICE if level == "low" else None

        return PredictionResponse(
            crop=crop,
            disease=disease,
            confidence=confidence,
            confidence_level=level,
            advice=advice,
        )


# Singleton — models are loaded once at import / startup
inference_service = InferenceService()
