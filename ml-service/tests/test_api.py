from fastapi.testclient import TestClient
from app.main import app
import io
from PIL import Image

client = TestClient(app)

def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}

def _make_test_image() -> io.BytesIO:
    """Create a small in-memory RGB image for testing."""
    img = Image.new('RGB', (100, 100), color='green')
    buf = io.BytesIO()
    img.save(buf, format='PNG')
    buf.seek(0)
    return buf

def test_predict_tomato_success():
    from app.config import settings
    settings.require_auth = False

    response = client.post(
        "/predict/tomato",
        files={"file": ("test_leaf.png", _make_test_image(), "image/png")}
    )

    assert response.status_code == 200
    data = response.json()
    assert data["crop"] == "tomato"
    assert "disease" in data
    assert 0.0 <= data["confidence"] <= 1.0
    assert data["confidence_level"] in ("high", "medium", "low")

def test_predict_paddy_success():
    from app.config import settings
    settings.require_auth = False

    response = client.post(
        "/predict/paddy",
        files={"file": ("test_leaf.png", _make_test_image(), "image/png")}
    )

    assert response.status_code == 200
    data = response.json()
    assert data["crop"] == "paddy"
    assert "disease" in data
    assert 0.0 <= data["confidence"] <= 1.0
    assert data["confidence_level"] in ("high", "medium", "low")

def test_predict_chilli_returns_404():
    from app.config import settings
    settings.require_auth = False

    response = client.post(
        "/predict/chilli",
        files={"file": ("test_leaf.png", _make_test_image(), "image/png")}
    )

    assert response.status_code == 404
    assert "not supported" in response.json()["detail"].lower()

def test_predict_legacy_returns_400():
    from app.config import settings
    settings.require_auth = False

    response = client.post(
        "/predict",
        files={"file": ("test_leaf.png", _make_test_image(), "image/png")}
    )

    assert response.status_code == 400
    assert "specify a crop" in response.json()["detail"].lower()

def test_predict_invalid_file():
    from app.config import settings
    settings.require_auth = False

    response = client.post(
        "/predict/tomato",
        files={"file": ("test.txt", b"this is not an image", "text/plain")}
    )

    assert response.status_code == 400
    assert "File must be an image" in response.json()["detail"]

def test_predict_unauthorized():
    from app.config import settings
    settings.require_auth = True
    settings.supabase_jwt_secret = "testsecret"

    response = client.post(
        "/predict/tomato",
        files={"file": ("test_leaf.png", b"dummy", "image/png")}
    )
    assert response.status_code == 401

def test_predict_payload_too_large():
    from app.config import settings
    settings.require_auth = False
    original_limit = settings.max_upload_size
    settings.max_upload_size = 100  # Set limit to 100 bytes

    try:
        response = client.post(
            "/predict/tomato",
            files={"file": ("large_leaf.png", b"x" * 200, "image/png")}
        )
        assert response.status_code == 413
    finally:
        settings.max_upload_size = original_limit

def test_low_confidence_has_advice():
    """Verify that low-confidence results include an advice field."""
    from app.config import settings
    settings.require_auth = False

    response = client.post(
        "/predict/tomato",
        files={"file": ("test_leaf.png", _make_test_image(), "image/png")}
    )

    assert response.status_code == 200
    data = response.json()
    # If confidence is low, advice must be present
    if data["confidence_level"] == "low":
        assert data["advice"] is not None
        assert len(data["advice"]) > 0
    else:
        # High/medium predictions may omit advice
        assert data.get("advice") is None or data["advice"] is None
