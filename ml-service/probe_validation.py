"""Offline validation probe: run any image through every FarmEasy gate and
print the exact numbers the server computes.

Read-only diagnostic tool - it never routes anything to inference and never
changes thresholds. Thresholds live in app/services/validation.py.

Usage (from the ml-service folder):
    .\\venv\\Scripts\\python.exe probe_validation.py path\\to\\photo1.jpg photo2.jpg ...
"""
from __future__ import annotations

import io
import logging
import sys

import numpy as np
from PIL import Image

# Silence the service's INFO logs so the probe output stays readable.
logging.getLogger("app.services.validation").setLevel(logging.ERROR)

from app.services.validation import (  # noqa: E402
    LEAF_CONFIDENCE_THRESHOLD,
    LEAF_LABELS,
    MIN_IMAGE_DIMENSION,
    MIN_PLANT_PIXEL_RATIO,
    NON_LEAF_LABELS,
    NON_TOMATO_CROP_LABELS,
    TOMATO_CONFIDENCE_THRESHOLD,
    TOMATO_LABELS,
    validation_service,
)
import torch  # noqa: E402

_PREFIX = "a photograph of "


def hsv_plant_ratio(image: Image.Image) -> float:
    """Same computation as _check_hsv_plant_colors, but returns the ratio."""
    thumb = image.copy()
    thumb.thumbnail((224, 224))
    arr = np.array(thumb.convert("HSV"))
    H, S, V = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    mask = (H >= 20) & (H <= 110) & (S >= 38) & (V >= 38)
    return float(np.sum(mask) / mask.size)


def clip_table(
    image: Image.Image, text_features: torch.Tensor, labels: list[str]
) -> list[tuple[str, float]]:
    """Softmax over `labels` in the SAME order the text features were built.

    The service builds its feature matrix from LEAF_LABELS + NON_LEAF_LABELS
    (leaf stage) and TOMATO_LABELS + NON_TOMATO_CROP_LABELS (crop stage), so
    index order preserves the group boundary. No sorting here.
    """
    image_input = validation_service._preprocess(image).unsqueeze(0)
    with torch.no_grad():
        image_features = validation_service._model.encode_image(image_input)
        image_features /= image_features.norm(dim=-1, keepdim=True)
        # Mirror the service: CLIP zero-shot applies the learned temperature.
        logit_scale = validation_service._model.logit_scale.exp()
        probs = (logit_scale * image_features @ text_features.T).softmax(dim=-1)[0]
    return list(zip(labels, (float(p) for p in probs)))


def short_label(label: str) -> str:
    return label.replace(_PREFIX, "").rstrip(".")


def top_rows(rows: list[tuple[str, float]], n: int = 3) -> list[tuple[str, float]]:
    return sorted(rows, key=lambda x: x[1], reverse=True)[:n]


def probe(path: str) -> None:
    try:
        with open(path, "rb") as fh:
            image_bytes = fh.read()
        image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except Exception as exc:  # noqa: BLE001
        print(f"\n=== {path}\nDECODE FAIL: {exc}")
        return

    w, h = image.size
    too_small = w < MIN_IMAGE_DIMENSION or h < MIN_IMAGE_DIMENSION
    print(f"\n=== {path}")
    print(f"size: {w}x{h}  |  dimension gate: {'REJECT' if too_small else 'PASS'}")
    if too_small:
        return

    ratio = hsv_plant_ratio(image)
    hsv_ok = ratio >= MIN_PLANT_PIXEL_RATIO
    print(
        f"HSV:  plant_ratio={ratio:.3f}  (min {MIN_PLANT_PIXEL_RATIO:.2f})"
        f"  -> {'PASS' if hsv_ok else 'REJECT'}"
    )
    if not hsv_ok:
        print("   verdict: rejected by HSV gate - CLIP stages not reached")
        return

    validation_service._ensure_clip_loaded()
    if not validation_service._clip_available:
        print("CLIP: NOT LOADED (fail-closed would reject all uploads)")
        return

    # ── Stage 1: leaf vs non-leaf ────────────────────────────────────────
    leaf_table = clip_table(
        image, validation_service._leaf_text_features, LEAF_LABELS + NON_LEAF_LABELS
    )
    leaf_rows = leaf_table[: len(LEAF_LABELS)]
    non_rows = leaf_table[len(LEAF_LABELS) :]
    leaf_prob = sum(p for _, p in leaf_rows)
    best_non = max(non_rows, key=lambda x: x[1])
    leaf_ok = leaf_prob >= LEAF_CONFIDENCE_THRESHOLD

    print(
        f"CLIP leaf check: leaf_prob={leaf_prob:.3f}"
        f"  (min {LEAF_CONFIDENCE_THRESHOLD:.2f})"
        f"  -> {'PASS' if leaf_ok else 'REJECT'}"
    )
    print(f"    top non-leaf: '{short_label(best_non[0])}' p={best_non[1]:.3f}")
    print(
        "    leaf labels:",
        ", ".join(f"'{short_label(l)}'={p:.3f}" for l, p in leaf_rows),
    )
    print(
        "    non-leaf top3:",
        ", ".join(f"'{short_label(l)}'={p:.3f}" for l, p in top_rows(non_rows)),
    )

    # ── Stage 2: tomato vs other crops ───────────────────────────────────
    crop_table = clip_table(
        image,
        validation_service._crop_text_features,
        TOMATO_LABELS + NON_TOMATO_CROP_LABELS,
    )
    tomato_rows = crop_table[: len(TOMATO_LABELS)]
    other_rows = crop_table[len(TOMATO_LABELS) :]
    tomato_prob = sum(p for _, p in tomato_rows)
    best_other = max(other_rows, key=lambda x: x[1])
    tomato_ok = tomato_prob >= TOMATO_CONFIDENCE_THRESHOLD

    print(
        f"CLIP crop check: tomato_prob={tomato_prob:.3f}"
        f"  (min {TOMATO_CONFIDENCE_THRESHOLD:.2f})"
        f"  -> {'PASS' if tomato_ok else 'REJECT'}"
    )
    print(f"    top other-crop: '{short_label(best_other[0])}' p={best_other[1]:.3f}")
    print(
        "    tomato labels:",
        ", ".join(f"'{l}'={p:.3f}" for l, p in tomato_rows),
    )
    print(
        "    other top3:",
        ", ".join(f"'{short_label(l)}'={p:.3f}" for l, p in top_rows(other_rows)),
    )

    print(
        "Overall:",
        " | ".join(
            [
                "dim:PASS",
                "hsv:PASS",
                f"leaf:{'PASS' if leaf_ok else 'REJECT'}",
                f"tomato:{'PASS' if tomato_ok else 'REJECT'}",
            ]
        ),
    )


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args:
        print(
            "Usage: .\\venv\\Scripts\\python.exe probe_validation.py image1.jpg [image2.jpg ...]\n"
            "(no image supplied)"
        )
        sys.exit(0)
    for arg in args:
        probe(arg)
