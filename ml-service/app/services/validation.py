"""
Image validation service — Pre-inference validation using HSV + CLIP zero-shot classification.

Validates uploaded images BEFORE the disease classifier is invoked:
1. File decode and dimension check
2. Fast HSV plant-colour pre-filter (minimum green/yellow/brown pixels)
3. CLIP zero-shot leaf detection (rejects jeans, people, objects, furniture, etc.)
4. CLIP zero-shot crop check (rejects non-tomato plant leaves when crop is tomato)

Policy (per spec):
- The classifier is NEVER run unless every validation stage passes.
- If the CLIP validator itself is unavailable (weights/dependency missing),
  validation FAILS CLOSED with a "temporarily unavailable" message — we do not
  silently fall back to HSV-only acceptance, because an unvalidated image must
  never reach inference.
"""

import io
import asyncio
import logging
from typing import Tuple

import numpy as np
import torch
from PIL import Image

logger = logging.getLogger(__name__)


class ValidationError(ValueError):
    """Raised when an upload must be rejected before inference.

    The message is always safe to show to the end user.
    """


# ─── Thresholds ────────────────────────────────────────────────────────────────

# HSV: minimum proportion of plant-coloured pixels
MIN_PLANT_PIXEL_RATIO = 0.05

# CLIP: minimum combined probability across all leaf-related labels
LEAF_CONFIDENCE_THRESHOLD = 0.30

# CLIP: minimum combined probability across tomato labels relative to other crops
TOMATO_CONFIDENCE_THRESHOLD = 0.20

# Image quality
MIN_IMAGE_DIMENSION = 64       # pixels
MAX_IMAGE_DIMENSION = 10_000   # pixels

# ─── Stage 1: Leaf vs Non-Leaf Zero-Shot Labels ────────────────────────────────
LEAF_LABELS = [
    "a photograph of a plant leaf",
    "a photograph of green leaves on a plant",
    "a close-up photograph of a diseased plant leaf with spots",
]

NON_LEAF_LABELS = [
    "a photograph of a person or human face",
    "a photograph of clothing, blue jeans, or fabric",
    "a photograph of food on a plate or table",
    "a photograph of an animal or pet",
    "a photograph of a building, room, or furniture",
    "a photograph of an electronic device or screen",
    "a photograph of a vehicle or car",
    "a photograph of text, a document, or a screenshot",
    "a photograph of random colours or an abstract pattern",
]

ALL_LEAF_LABELS = LEAF_LABELS + NON_LEAF_LABELS
_NUM_LEAF_LABELS = len(LEAF_LABELS)

# ─── Stage 2: Tomato Leaf vs Other Crops Zero-Shot Labels ─────────────────────
# The third prompt names the disease patterns users actually photograph
# (powdery mildew, lesions). Empirically validated: a real tomato leaf covered
# in powdery mildew scores 0.69 with this wording vs 0.12 with the previous
# generic "diseased" phrasing (which CLIP attributed to "a potato leaf").
TOMATO_LABELS = [
    "a photograph of a tomato leaf",
    "a close-up photograph of tomato foliage with leaflets",
    "a photograph of a tomato plant leaf covered in powdery mildew or spots",
]

NON_TOMATO_CROP_LABELS = [
    "a photograph of a corn leaf",
    "a photograph of a potato leaf",
    "a photograph of a wheat or rice leaf",
    "a photograph of a rose bush leaf",
    "a photograph of lawn grass or weed",
    "a photograph of broad tree leaves",
]

ALL_CROP_LABELS = TOMATO_LABELS + NON_TOMATO_CROP_LABELS
_NUM_TOMATO_LABELS = len(TOMATO_LABELS)


# ─── Service ──────────────────────────────────────────────────────────────────

class ImageValidationService:
    """Pre-inference image validation using HSV + CLIP zero-shot classification."""

    def __init__(self) -> None:
        self._model = None
        self._preprocess = None
        self._leaf_text_features: torch.Tensor | None = None
        self._crop_text_features: torch.Tensor | None = None
        self._clip_available = False
        self._load_attempted = False

    # ── Private helpers ──────────────────────────────────────────────────

    def _ensure_clip_loaded(self) -> None:
        """Lazy-load the CLIP model on first use (idempotent)."""
        if self._load_attempted:
            return
        self._load_attempted = True

        try:
            import open_clip  # type: ignore[import-untyped]

            model, _, preprocess = open_clip.create_model_and_transforms(
                "ViT-B-32", pretrained="laion2b_s34b_b79k"
            )
            model.eval()  # type: ignore[union-attr]
            tokenizer = open_clip.get_tokenizer("ViT-B-32")

            # Pre-compute and cache text embeddings for Stage 1 (leaf check)
            leaf_tokens = tokenizer(ALL_LEAF_LABELS)
            with torch.no_grad():
                leaf_features = model.encode_text(leaf_tokens)
                leaf_features /= leaf_features.norm(dim=-1, keepdim=True)

            # Pre-compute and cache text embeddings for Stage 2 (crop check)
            crop_tokens = tokenizer(ALL_CROP_LABELS)
            with torch.no_grad():
                crop_features = model.encode_text(crop_tokens)
                crop_features /= crop_features.norm(dim=-1, keepdim=True)

            self._model = model
            self._preprocess = preprocess
            self._leaf_text_features = leaf_features
            self._crop_text_features = crop_features
            self._clip_available = True
            logger.info("CLIP validation model loaded successfully (ViT-B-32)")

        except Exception as exc:
            self._clip_available = False
            logger.warning(
                "CLIP validator unavailable — validation will fail closed.  "
                "Install open-clip-torch / ensure weights are accessible.  "
                "Error: %s",
                exc,
            )

    async def warmup(self) -> None:
        """Preload the CLIP validator (call at service startup)."""
        await asyncio.to_thread(self._ensure_clip_loaded)

    def validator_ready(self) -> bool:
        return self._clip_available

    @staticmethod
    def _check_image_quality(image: Image.Image) -> Tuple[bool, str]:
        """Reject images that are too small or too large."""
        w, h = image.size
        if w < MIN_IMAGE_DIMENSION or h < MIN_IMAGE_DIMENSION:
            return False, (
                f"The image is too small ({w}×{h} px). "
                "Please upload a clearer, higher-resolution photo of the leaf."
            )
        if w > MAX_IMAGE_DIMENSION or h > MAX_IMAGE_DIMENSION:
            return False, (
                "The image dimensions are too large. "
                "Please resize and try again."
            )
        return True, ""

    @staticmethod
    def _check_hsv_plant_colors(image: Image.Image) -> Tuple[bool, str]:
        """Fast HSV pre-filter: reject images with negligible plant colour.

        Converts a thumbnail to HSV and counts pixels whose hue lies in
        the green/yellow/brown range with sufficient saturation and
        brightness. Images with fewer than 5 % plant-coloured pixels
        are rejected.
        """
        thumb = image.copy()
        thumb.thumbnail((224, 224))
        hsv_img = thumb.convert("HSV")
        arr = np.array(hsv_img)

        # PIL HSV mode: H 0-255 (mapped from 0°-360°)
        H, S, V = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

        is_plant_hue = (H >= 20) & (H <= 110)   # orange-brown → blue-green
        is_saturated = S >= 38                  # > ~15 %
        is_bright = V >= 38                     # > ~15 %

        plant_pixels = is_plant_hue & is_saturated & is_bright
        plant_ratio = np.sum(plant_pixels) / plant_pixels.size
        logger.info("HSV pre-filter: plant_ratio=%.3f (threshold %.2f)", plant_ratio, MIN_PLANT_PIXEL_RATIO)

        if plant_ratio < MIN_PLANT_PIXEL_RATIO:
            return False, (
                "The image does not appear to contain a plant or leaf. "
                "Please upload a clear photo of a tomato leaf."
            )
        return True, ""

    def _clip_leaf_probability(
        self, image: Image.Image
    ) -> Tuple[float, str]:
        """Return (leaf_probability, best_non_leaf_label) via CLIP."""
        image_input = self._preprocess(image).unsqueeze(0)

        with torch.no_grad():
            image_features = self._model.encode_image(image_input)
            image_features /= image_features.norm(dim=-1, keepdim=True)
            # CLIP zero-shot needs the learned temperature on the logits;
            # without it the softmax is x100 too soft (probabilities collapse
            # to near-uniform) and real leaves fall just below the gate.
            logit_scale = self._model.logit_scale.exp()
            similarity = (
                logit_scale * image_features @ self._leaf_text_features.T
            ).softmax(dim=-1)

        probs = similarity[0].cpu().numpy()
        leaf_prob = float(probs[:_NUM_LEAF_LABELS].sum())
        logger.info("CLIP leaf check: leaf_prob=%.3f (threshold %.2f)", leaf_prob, LEAF_CONFIDENCE_THRESHOLD)

        non_leaf_probs = probs[_NUM_LEAF_LABELS:]
        best_idx = int(non_leaf_probs.argmax())
        best_label = NON_LEAF_LABELS[best_idx]
        logger.info("CLIP leaf check: top non-leaf label '%s' p=%.3f", best_label, float(non_leaf_probs[best_idx]))

        return leaf_prob, best_label

    def _clip_crop_probability(
        self, image: Image.Image, crop: str
    ) -> Tuple[float, str]:
        """Return (crop_probability, best_other_crop_label) via CLIP."""
        if crop.lower() != "tomato" or self._crop_text_features is None:
            return 1.0, ""

        image_input = self._preprocess(image).unsqueeze(0)

        with torch.no_grad():
            image_features = self._model.encode_image(image_input)
            image_features /= image_features.norm(dim=-1, keepdim=True)
            # Same temperature correction as the leaf check (this method
            # previously relied on the crop gate sitting below uniform
            # chance, which masked the missing logit scale).
            logit_scale = self._model.logit_scale.exp()
            similarity = (
                logit_scale * image_features @ self._crop_text_features.T
            ).softmax(dim=-1)

        probs = similarity[0].cpu().numpy()
        tomato_prob = float(probs[:_NUM_TOMATO_LABELS].sum())
        logger.info("CLIP crop check: tomato_prob=%.3f (threshold %.2f)", tomato_prob, TOMATO_CONFIDENCE_THRESHOLD)

        other_probs = probs[_NUM_TOMATO_LABELS:]
        best_idx = int(other_probs.argmax())
        best_label = NON_TOMATO_CROP_LABELS[best_idx]
        logger.info("CLIP crop check: top other-crop label '%s' p=%.3f", best_label, float(other_probs[best_idx]))

        return tomato_prob, best_label

    # ── Public API ───────────────────────────────────────────────────────

    async def validate_crop_image(
        self, image_bytes: bytes, crop: str = "tomato"
    ) -> Tuple[bool, str]:
        """
        Validate that image_bytes contains a valid leaf of the specified crop.

        Returns (True, "") when all checks pass, or
        (False, human_readable_reason) when rejected.

        Stages:
        1. File decoding
        2. Image dimensions
        3. HSV plant-colour filter
        4. CLIP zero-shot leaf detection
        5. CLIP zero-shot crop-specific check
        """
        # 1. Decode
        try:
            image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except Exception:
            return False, (
                "The file could not be opened as an image. "
                "Please upload a valid JPEG or PNG photo."
            )

        # 2. Quality
        ok, reason = self._check_image_quality(image)
        if not ok:
            return False, reason

        # 3. HSV pre-filter
        ok, reason = self._check_hsv_plant_colors(image)
        if not ok:
            return False, reason

        # 4. CLIP leaf detection + Crop check
        self._ensure_clip_loaded()
        if not self._clip_available:
            # FAIL CLOSED: an unvalidated image must never reach inference.
            return False, (
                "Image validation is temporarily unavailable. "
                "Please try again in a few moments."
            )

        def _run_clip() -> Tuple[bool, str]:
            leaf_prob, best_non_leaf = self._clip_leaf_probability(image)
            if leaf_prob < LEAF_CONFIDENCE_THRESHOLD:
                readable = best_non_leaf.replace("a photograph of ", "")
                return False, (
                    "The image does not appear to contain a plant leaf. "
                    f"It looks more like {readable}. "
                    "Please upload a clear, close-up photo of a tomato leaf."
                )

            if crop.lower() == "tomato":
                crop_prob, best_other = self._clip_crop_probability(image, crop)
                if crop_prob < TOMATO_CONFIDENCE_THRESHOLD:
                    other_clean = best_other.replace("a photograph of ", "")
                    return False, (
                        "The uploaded image appears to be a plant, but does not "
                        f"look like a tomato leaf (resembles {other_clean}). "
                        "FarmEasy currently specializes in tomato leaf diagnosis. "
                        "Please upload a photo of a tomato plant leaf."
                    )
            return True, ""

        return await asyncio.to_thread(_run_clip)

    async def validate_gate(self, image_bytes: bytes, crop: str = "tomato") -> None:
        """Validate and RAISE ValidationError on rejection (for the predict path)."""
        ok, reason = await self.validate_crop_image(image_bytes, crop)
        if not ok:
            raise ValidationError(reason)

    async def validate_leaf_image(
        self, image_bytes: bytes
    ) -> Tuple[bool, str]:
        """Backward-compatible leaf validation."""
        return await self.validate_crop_image(image_bytes, crop="")


# Singleton
validation_service = ImageValidationService()
