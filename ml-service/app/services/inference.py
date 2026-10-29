"""
Disease inference service (MobileNetV2 TorchScript checkpoint).

Design principles:
- Models load LAZILY and never crash the process at import time. A missing or
  incompatible checkpoint degrades to explicit 503 responses instead.
- The disease classifier is ONLY ever invoked after image validation has
  succeeded (see validation.py) — this is enforced by the call order here.
- Raw softmax outputs are treated as UNCALIBRATED scores, never probabilities.
"""

import json
import io
import asyncio
from pathlib import Path
from typing import Dict

import torch
import torch.nn.functional as F
from torchvision import transforms
from PIL import Image

from app.schemas.prediction import PredictionResponse, CandidatePrediction
from app.services.validation import validation_service, ValidationError

# ─── Constants ─────────────────────────────────────────────────────────────────
MODELS_DIR = Path(__file__).resolve().parent.parent / "models"

# Mapping from model raw class names to normalized disease slugs
DISEASE_SLUG_MAP: Dict[str, str] = {
    "Tomato_Bacterial_spot": "bacterial-spot",
    "Tomato_Early_blight": "early-blight",
    "Tomato_Late_blight": "late-blight",
    "Tomato_Leaf_Mold": "leaf-mold",
    "Tomato_Septoria_leaf_spot": "septoria-leaf-spot",
    "Tomato_Spider_mites_Two_spotted_spider_mite": "spider-mites",
    "Tomato__Target_Spot": "target-spot",
    "Tomato__Tomato_YellowLeaf__Curl_Virus": "yellow-leaf-curl-virus",
    "Tomato__Tomato_mosaic_virus": "mosaic-virus",
    "Tomato_healthy": "healthy",
}

SUPPORTED_CROPS = ("tomato",)

# ImageNet normalisation (must match training preprocessing)
IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]

# ── Confidence banding & OOD gates ─────────────────────────────────────────
# The hard reject floor is intentionally BELOW the "high" band so that a
# genuine-but-uncertain leaf photo can still be returned with explicit
# uncertainty messaging instead of a dead-end error.
MAX_ENTROPY_THRESHOLD = 1.5      # reject if prediction entropy exceeds this
MIN_ENERGY_THRESHOLD = 4.0       # reject if max raw logit is below this
MIN_CONFIDENCE_THRESHOLD = 0.62  # hard reject below this (nothing reports "low confidence" above it)

HIGH_THRESHOLD = 0.85
MEDIUM_THRESHOLD = 0.75

# Preprocessing transform — resize shortest edge to 256, center crop to 224, convert to tensor, normalise
_preprocess = transforms.Compose([
    transforms.Resize(256),
    transforms.CenterCrop(224),
    transforms.ToTensor(),
    transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
])

LOW_CONFIDENCE_ADVICE = (
    "The model is not highly confident about this prediction. Please review "
    "the symptom verification step carefully, consider retaking the photo "
    "with better lighting and a clearer view of the affected area, or consult "
    "a local agricultural expert."
)


class ModelUnavailableError(RuntimeError):
    """Raised when a checkpoint cannot be loaded for a supported crop."""


class InferenceService:
    """Loads TorchScript models lazily for supported crops and runs real inference."""

    def __init__(self) -> None:
        self._models: Dict[str, torch.jit.ScriptModule] = {}
        self._classes: Dict[str, list[str]] = {}
        self._load_attempted: set[str] = set()

    # ── private helpers ──────────────────────────────────────────────────

    def _load_model(self, crop: str) -> None:
        """Load the checkpoint for *crop* once; remember failures as errors."""
        if crop in self._load_attempted:
            return
        self._load_attempted.add(crop)

        crop_dir = MODELS_DIR / crop.capitalize()
        model_path = crop_dir / f"{crop}_model.pt"
        classes_path = crop_dir / f"{crop}_classes.json"

        if not model_path.exists():
            raise ModelUnavailableError(
                f"Model file not found: {model_path}. Place the supplied "
                f"TorchScript checkpoint and class map under {crop_dir}."
            )
        if not classes_path.exists():
            raise ModelUnavailableError(
                f"Classes file not found: {classes_path}."
            )

        try:
            self._models[crop] = torch.jit.load(
                str(model_path), map_location=torch.device("cpu")
            )
            self._models[crop].eval()
            with open(classes_path, "r", encoding="utf-8") as f:
                self._classes[crop] = json.load(f)
        except Exception as exc:
            raise ModelUnavailableError(
                f"Failed to load model for crop '{crop}': {exc}"
            ) from exc

    def model_status(self, crop: str = "tomato") -> tuple[bool, str]:
        """(is_ready, detail) for /health reporting."""
        try:
            self._load_model(crop)
            return True, "ready"
        except ModelUnavailableError as exc:
            return False, str(exc)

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
        """Shannon entropy of the probability distribution (base-e, via torch.log).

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

        Ordering guarantee: validation ALWAYS runs first and gates the
        classifier — an invalid image never reaches the model.

        Applies three layers of out-of-distribution (OOD) validation after
        inference:
          1. Prediction entropy — rejects "confused" distributions
          2. Energy score (max logit) — rejects weakly-activated inputs
          3. Confidence floor — rejects uncertain top-class predictions
        """
        if crop not in SUPPORTED_CROPS:
            raise ValueError(f"Unsupported crop: {crop}")

        self._load_model(crop)  # may raise ModelUnavailableError → 503 upstream

        # STAGE 1 & 2: Pre-inference validation (quality, HSV, CLIP leaf & crop check)
        # A ValidationError here means the classifier is never invoked.
        await validation_service.validate_gate(image_bytes, crop=crop)

        try:
            image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except Exception as exc:
            raise ValueError(f"Invalid image file: {exc}") from exc

        input_tensor: torch.Tensor = _preprocess(image).unsqueeze(0)  # [1,3,224,224]

        # Run inference off the async event loop to keep FastAPI responsive
        model = self._models[crop]
        classes = self._classes[crop]

        def _infer() -> dict:
            with torch.no_grad():
                logits = model(input_tensor)
                probs = F.softmax(logits, dim=1)[0]
                top_probs, top_idx = torch.topk(probs, k=len(classes), sorted=True)
                entropy = self._compute_entropy(probs)
                energy = self._compute_energy(logits[0])
            return {
                "top": [(classes[i.item()], float(p.item())) for p, i in zip(top_probs, top_idx)],
                "entropy": entropy,
                "energy": energy,
            }

        result = await asyncio.to_thread(_infer)
        ordered = result["top"]
        entropy, energy = result["entropy"], result["energy"]
        disease, confidence = ordered[0]

        # ── Layer 1: Entropy gate ───────────────────────────────────────
        if entropy > MAX_ENTROPY_THRESHOLD:
            raise ValidationError(
                "The uploaded image does not appear to be a recognisable "
                "tomato leaf. Please upload a clear, close-up photo of a "
                "tomato leaf."
            )

        # ── Layer 2: Energy gate ────────────────────────────────────────
        if energy < MIN_ENERGY_THRESHOLD:
            raise ValidationError(
                "The uploaded image does not appear to be a tomato leaf. "
                "Please make sure the photo clearly shows the tomato leaf "
                "and try again."
            )

        # ── Layer 3: Confidence floor ───────────────────────────────────
        if confidence < MIN_CONFIDENCE_THRESHOLD:
            raise ValidationError(
                "The image could not be identified with sufficient "
                "confidence. Please retake the photo with better lighting "
                "and a clearer view of the leaf, or consult a local "
                "agricultural expert."
            )

        level = self._confidence_level(confidence)
        advice = LOW_CONFIDENCE_ADVICE if level in ("low", "medium") else None

        def _slug(name: str) -> str:
            return DISEASE_SLUG_MAP.get(
                name, name.lower().replace("_", "-").strip("-")
            )

        # Up to 3 leading candidates (descending), deduplicated by raw name.
        candidates: list[CandidatePrediction] = []
        seen: set[str] = set()
        for name, score in ordered:
            if len(candidates) >= 3:
                break
            if name in seen:
                continue
            seen.add(name)
            candidates.append(
                CandidatePrediction(disease=name, disease_slug=_slug(name), score=round(score, 4))
            )

        return PredictionResponse(
            crop=crop,
            disease=disease,
            disease_slug=_slug(disease),
            confidence=round(confidence, 4),
            confidence_level=level,
            advice=advice,
            top_candidates=candidates,
        )


# Singleton — models are loaded lazily on first prediction
inference_service = InferenceService()
