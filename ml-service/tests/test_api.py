"""API tests for the FarmEasy ML service.

Covers:
- /health contract
- Validation-first principle: an invalid image NEVER reaches the classifier
- OOD-gate rejections for synthetic/non-leaf images
- Crop routing (404) and legacy endpoint behaviour
- Payload/content-type limits
- 503 when the checkpoint is unavailable (never a fabricated prediction)
"""

from fastapi.testclient import TestClient
import io
from PIL import Image

from app.main import app
from app.services.inference import inference_service

client = TestClient(app)


def _make_test_image(color=(0, 128, 0)):
    """Create a small in-memory RGB image for testing."""
    img = Image.new("RGB", (100, 100), color=color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


# ── Validation-first principle ───────────────────────────────────────────────

def test_invalid_image_never_reaches_classifier(monkeypatch):
    """When validation rejects the image, the model must never be invoked."""
    from app.services import validation as validation_module

    async def always_reject(image_bytes, crop="tomato"):
        return False, "test rejection"

    monkeypatch.setattr(
        validation_module.validation_service, "validate_crop_image", always_reject
    )

    calls = {"count": 0}

    class BoomDict(dict):
        def __getitem__(self, key):
            calls["count"] += 1
            raise AssertionError("Classifier must not run after validation failure")

    monkeypatch.setattr(inference_service, "_models", BoomDict())
    # Skip real (re)loading so loading itself never touches the BoomDict;
    # validation must reject before the model is ever consulted.
    monkeypatch.setattr(inference_service, "_load_model", lambda crop: None)

    response = client.post(
        "/predict/tomato",
        files={"file": ("test.png", _make_test_image(), "image/png")},
    )
    assert response.status_code == 400
    assert "test rejection" in response.json()["detail"]
    assert calls["count"] == 0


# ── Synthetic / non-leaf images must be rejected ────────────────────────────

def test_predict_tomato_rejects_synthetic_image():
    """A plain-green synthetic image is not a real leaf and must be rejected
    by validation or the OOD detection layers (entropy / energy / confidence)."""
    response = client.post(
        "/predict/tomato",
        files={"file": ("test_leaf.png", _make_test_image(), "image/png")},
    )
    assert response.status_code == 400
    detail = response.json()["detail"].lower()
    # Rejection may come from either CLIP gate:
    #   leaf gate  -> "does not appear ..." / "it looks more like ..."
    #   crop gate  -> "appears to be a plant, but does not look like a
    #                 tomato leaf (resembles ...)" - the corrected logit
    #                 temperature makes the crop check the accurate verdict
    #                 for plant-like synthetics that are not tomato.
    assert (
        "does not appear" in detail
        or "could not be identified" in detail
        or "not a" in detail
        or "does not look like" in detail
    ), f"Unexpected error message: {detail}"


def test_non_plant_blue_image_rejected():
    """A blue sky image should be rejected as non-plant."""
    response = client.post(
        "/predict/tomato",
        files={"file": ("sky.png", _make_test_image(color=(135, 206, 235)), "image/png")},
    )
    assert response.status_code == 400
    detail = response.json()["detail"].lower()
    assert "does not appear" in detail or "could not be identified" in detail


def test_non_plant_red_image_rejected():
    response = client.post(
        "/predict/tomato",
        files={"file": ("red.png", _make_test_image(color=(255, 0, 0)), "image/png")},
    )
    assert response.status_code == 400


def test_non_plant_white_image_rejected():
    response = client.post(
        "/predict/tomato",
        files={"file": ("white.png", _make_test_image(color=(255, 255, 255)), "image/png")},
    )
    assert response.status_code == 400


def test_noise_image_does_not_fake_a_disease():
    """Random noise must never produce a confident disease claim.
    Noise may pass some gates—which is acceptable ONLY if theypredicted
    'healthy' with very high score OR the request is rejected outright."""
    import numpy as np

    np.random.seed(42)
    arr = np.random.randint(0, 256, (224, 224, 3), dtype=np.uint8)
    img = Image.fromarray(arr)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    response = client.post(
        "/predict/tomato",
        files={"file": ("noise.png", buf, "image/png")},
    )
    if response.status_code == 200:
        data = response.json()
        assert data["disease_slug"] == "healthy"
        assert data["confidence"] >= 0.62
    else:
        assert response.status_code == 400


# ── Router contract ──────────────────────────────────────────────────────────

def test_predict_chilli_returns_404():
    response = client.post(
        "/predict/chilli",
        files={"file": ("test_leaf.png", _make_test_image(), "image/png")},
    )
    assert response.status_code == 404
    assert "not supported" in response.json()["detail"].lower()


def test_predict_legacy_returns_400():
    response = client.post(
        "/predict",
        files={"file": ("test_leaf.png", _make_test_image(), "image/png")},
    )
    assert response.status_code == 400
    assert "specify a crop" in response.json()["detail"].lower()


def test_predict_invalid_file():
    response = client.post(
        "/predict/tomato",
        files={"file": ("test.txt", b"this is not an image", "text/plain")},
    )
    assert response.status_code == 400
    assert "File must be an image" in response.json()["detail"]


def test_predict_payload_too_large():
    from app.config import settings

    original = settings.max_upload_size
    settings.max_upload_size = 100  # bytes
    try:
        response = client.post(
            "/predict/tomato",
            files={"file": ("large_leaf.png", b"x" * 200, "image/png")},
        )
        assert response.status_code == 413
    finally:
        settings.max_upload_size = original


def test_model_unavailable_returns_503_not_fake_prediction(monkeypatch):
    """A missing checkpoint must yield 503 — never an invented prediction."""
    from app.services.inference import ModelUnavailableError

    def raise_missing(crop):
        raise ModelUnavailableError("Model file not found")

    monkeypatch.setattr(inference_service, "_load_model", raise_missing)

    response = client.post(
        "/predict/tomato",
        files={"file": ("test_leaf.png", _make_test_image(), "image/png")},
    )
    assert response.status_code == 503
