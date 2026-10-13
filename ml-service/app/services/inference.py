import json
import io
import asyncio
import math
from pathlib import Path
from typing import Dict

import torch
import torch.nn.functional as F
from torchvision import transforms
from PIL import Image
import numpy as np

from app.schemas.prediction import PredictionResponse

# ─── Constants ─────────────────────────────────────────────────────────────────
MODELS_DIR = Path(__file__).resolve().parent.parent / "models"

# ImageNet normalisation (must match training preprocessing)
IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]

# Confidence thresholds per ML_SPEC.md
HIGH_THRESHOLD = 0.80
MEDIUM_THRESHOLD = 0.50

# ── Out-of-distribution (OOD) detection thresholds ──────────────────────────
# These guard against non-plant images and ambiguous predictions.
# Uniform distribution over 10 classes has entropy ≈ 2.30; real leaf images
# produce much lower entropy because one class dominates.
MAX_ENTROPY_THRESHOLD = 1.5   # Reject if prediction entropy exceeds this
MIN_ENERGY_THRESHOLD = 4.0    # Reject if max raw logit is below this
MIN_CONFIDENCE_THRESHOLD = 0.85  # Reject if top-class probability is below this

SUPPORTED_CROPS = ("tomato",)

# Preprocessing transform — resize shortest edge to 256, center crop to 224, convert to tensor, normalise
_preprocess = transforms.Compose([
    transforms.Resize(256),
    transforms.CenterCrop(224),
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

    # ── OOD helpers ──────────────────────────────────────────────────────

    @staticmethod
    def _compute_entropy(probs: torch.Tensor) -> float:
        """Shannon entropy of the probability distribution (base-e).

        Low entropy → model is confident about one class (likely real input).
        High entropy → probability is spread across classes (likely OOD).
        """
        log_probs = torch.log(probs + 1e-10)
        return -(probs * log_probs).sum().item()

    @staticmethod
    def _compute_energy(logits: torch.Tensor) -> float:
        """Max raw logit value (energy score).

        High energy → model strongly activates on recognised features.
        Low energy → weak activations across all classes (likely OOD).
        """
        return logits.max().item()

    # ── public API ───────────────────────────────────────────────────────

    async def predict_image(
        self, image_bytes: bytes, crop: str
    ) -> PredictionResponse:
        """
        Run real TorchScript inference for *crop* on the supplied image bytes.

        Applies three layers of out-of-distribution (OOD) validation before
        returning a prediction:
          1. Prediction entropy — rejects "confused" distributions
          2. Energy score (max logit) — rejects weakly-activated inputs
          3. Confidence floor — rejects uncertain top-class predictions
        """
        if crop not in self._models:
            raise ValueError(f"Unsupported crop: {crop}")

        # Validate and prepare the image
        try:
            image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except Exception as exc:
            raise ValueError(f"Invalid image file: {exc}") from exc

        # ── Layer 0: HSV Color Thresholding (Is it a plant?) ────────────
        # Before sending to the neural network, do a basic check to see if 
        # the image even contains leaf-like colors (Green/Yellow/Brown).
        # Convert a thumbnail to HSV to save processing time
        thumb = image.copy()
        thumb.thumbnail((224, 224))
        hsv_img = thumb.convert("HSV")
        arr = np.array(hsv_img)
        
        # In PIL HSV mode: H is 0-255 (mapped from 0-360)
        # Hue 20 (approx 28 deg, orange/brown) to 110 (approx 155 deg, bluish-green)
        H, S, V = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
        
        is_plant_hue = (H >= 20) & (H <= 110)
        is_saturated = (S >= 38) # > 15% saturation (not gray)
        is_bright = (V >= 38)    # > 15% brightness (not black)
        
        plant_pixels = is_plant_hue & is_saturated & is_bright
        plant_ratio = np.sum(plant_pixels) / plant_pixels.size
        
        if plant_ratio < 0.05: # At least 5% of the image must be plant-colored
            raise ValueError(
                "The image does not appear to contain a plant or leaf. "
                "Please upload a clear photo of a tomato leaf."
            )

        input_tensor: torch.Tensor = _preprocess(image).unsqueeze(0)  # [1,3,224,224]

        # Run inference off the async event loop to keep FastAPI responsive
        model = self._models[crop]
        classes = self._classes[crop]

        def _infer() -> tuple[str, float, float, float]:
            with torch.no_grad():
                logits = model(input_tensor)
                probs = F.softmax(logits, dim=1)
                max_prob, max_idx = torch.max(probs, dim=1)
                predicted_class = classes[max_idx.item()]
                confidence = round(max_prob.item(), 4)

                entropy = InferenceService._compute_entropy(probs[0])
                energy = InferenceService._compute_energy(logits[0])
            return predicted_class, confidence, entropy, energy

        disease, confidence, entropy, energy = await asyncio.to_thread(_infer)

        # ── Layer 1: Entropy gate ───────────────────────────────────────
        # High entropy means probability is spread across classes — the
        # model does not recognise the input as any specific disease/leaf.
        if entropy > MAX_ENTROPY_THRESHOLD:
            raise ValueError(
                "The uploaded image does not appear to be a recognisable "
                "tomato leaf. Please upload a clear, close-up photo of a "
                "tomato leaf."
            )

        # ── Layer 2: Energy gate ────────────────────────────────────────
        # Low max-logit means the model's neurons did not fire strongly on
        # any learned pattern — typical of completely unrelated images.
        if energy < MIN_ENERGY_THRESHOLD:
            raise ValueError(
                "The uploaded image does not appear to be a tomato leaf. "
                "Please make sure the photo clearly shows the tomato leaf "
                "and try again."
            )

        # ── Layer 3: Confidence gate ────────────────────────────────────
        # Even if entropy/energy pass, a low top-class probability means
        # the model is not certain enough for a reliable diagnosis.
        if confidence < MIN_CONFIDENCE_THRESHOLD:
            raise ValueError(
                "The image could not be identified with sufficient "
                "confidence. Please retake the photo with better lighting "
                "and a clearer view of the leaf, or consult a local "
                "agricultural expert."
            )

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
