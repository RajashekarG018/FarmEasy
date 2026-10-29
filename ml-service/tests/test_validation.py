import io
import pytest
from PIL import Image
from app.services.validation import validation_service, ImageValidationService

def _create_image(size=(100, 100), color=(0, 128, 0), fmt="PNG") -> bytes:
    img = Image.new("RGB", size, color=color)
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()

@pytest.mark.anyio
async def test_corrupt_bytes_rejected():
    ok, reason = await validation_service.validate_crop_image(b"not_an_image_data", crop="tomato")
    assert not ok
    assert "could not be opened as an image" in reason.lower()

@pytest.mark.anyio
async def test_tiny_image_rejected():
    tiny_bytes = _create_image(size=(32, 32), color=(34, 139, 34))
    ok, reason = await validation_service.validate_crop_image(tiny_bytes, crop="tomato")
    assert not ok
    assert "too small" in reason.lower()

@pytest.mark.anyio
async def test_blue_sky_rejected_by_hsv():
    blue_bytes = _create_image(size=(120, 120), color=(0, 0, 255))
    ok, reason = await validation_service.validate_crop_image(blue_bytes, crop="tomato")
    assert not ok
    assert "does not appear to contain a plant" in reason.lower()

@pytest.mark.anyio
async def test_red_fabric_rejected_by_hsv():
    red_bytes = _create_image(size=(120, 120), color=(255, 0, 0))
    ok, reason = await validation_service.validate_crop_image(red_bytes, crop="tomato")
    assert not ok
    assert "does not appear to contain a plant" in reason.lower()

@pytest.mark.anyio
async def test_clip_mock_non_leaf_rejected(monkeypatch):
    """When CLIP identifies an image as clothing/jeans, validation must reject it."""
    service = ImageValidationService()
    service._clip_available = True
    # Mock clip leaf prob to 0.05 (< 0.30)
    service._clip_leaf_probability = lambda img: (0.05, "a photograph of clothing, blue jeans, or fabric")
    
    # Image has plant color to pass HSV
    green_bytes = _create_image(size=(100, 100), color=(60, 120, 40))
    ok, reason = await service.validate_crop_image(green_bytes, crop="tomato")
    assert not ok
    assert "does not appear to contain a plant leaf" in reason.lower()
    assert "jeans" in reason.lower() or "clothing" in reason.lower()

@pytest.mark.anyio
async def test_clip_mock_non_tomato_rejected(monkeypatch):
    """When CLIP identifies an image as a corn leaf, validation must reject for tomato."""
    service = ImageValidationService()
    service._clip_available = True
    # Passes leaf check
    service._clip_leaf_probability = lambda img: (0.85, "")
    # Fails tomato check (< 0.20)
    service._clip_crop_probability = lambda img, crop: (0.08, "a photograph of a corn leaf")
    
    green_bytes = _create_image(size=(100, 100), color=(60, 120, 40))
    ok, reason = await service.validate_crop_image(green_bytes, crop="tomato")
    assert not ok
    assert "corn leaf" in reason.lower()
    assert "tomato" in reason.lower()

@pytest.mark.anyio
async def test_clip_mock_valid_tomato_passes():
    service = ImageValidationService()
    service._clip_available = True
    service._clip_leaf_probability = lambda img: (0.90, "")
    service._clip_crop_probability = lambda img, crop: (0.80, "")
    
    green_bytes = _create_image(size=(100, 100), color=(60, 120, 40))
    ok, reason = await service.validate_crop_image(green_bytes, crop="tomato")
    assert ok
    assert reason == ""
