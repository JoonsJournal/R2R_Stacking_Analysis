from fastapi.testclient import TestClient

import barshape
from app.main import app


def test_package_importable():
    assert barshape.__version__


def test_health():
    assert TestClient(app).get("/health").json() == {"status": "ok"}
