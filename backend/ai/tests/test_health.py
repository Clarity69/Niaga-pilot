import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app


@pytest.mark.parametrize("mode", ["gemini", "simulasi"])
def test_health(monkeypatch, mode):
    # Diatur di sini supaya hasil uji tidak bergantung pada isi .env komputer yang menjalankan.
    monkeypatch.setattr(settings, "llm_provider", mode)
    res = TestClient(app).get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "service": "ai", "mode": mode}
