import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.ml.features import RawProduct, catalog_features
from app.ml.labels import rule_label

TOKEN = "test-internal-token-0000"


@pytest.fixture(autouse=True)
def _token(monkeypatch):
    monkeypatch.setattr(settings, "internal_token", TOKEN)


def series(rate: float, days: int = 30, zeros_last: int = 0) -> list[int]:
    s = [int(rate)] * days
    for i in range(zeros_last):
        s[-1 - i] = 0
    return s


def catalog():
    return [
        # laris: jauh di atas rata-rata, stok aman
        {
            "product_id": "hot",
            "daily_units": series(12),
            "stock": 120,
            "min_stock": 20,
            "price": 5000,
            "cost": 2500,
            "days_since_last_sale": 0,
        },
        # berisiko_habis: laku, stok di bawah minimum
        {
            "product_id": "risk",
            "daily_units": series(5),
            "stock": 2,
            "min_stock": 10,
            "price": 45000,
            "cost": 20000,
            "days_since_last_sale": 0,
        },
        # lambat: tidak terjual 26 hari
        {
            "product_id": "slow",
            "daily_units": series(1, zeros_last=26),
            "stock": 30,
            "min_stock": 5,
            "price": 150000,
            "cost": 90000,
            "days_since_last_sale": 26,
        },
        # stabil
        {
            "product_id": "ok1",
            "daily_units": series(3),
            "stock": 40,
            "min_stock": 8,
            "price": 15000,
            "cost": 9000,
            "days_since_last_sale": 0,
        },
        {
            "product_id": "ok2",
            "daily_units": series(3),
            "stock": 35,
            "min_stock": 8,
            "price": 12000,
            "cost": 7000,
            "days_since_last_sale": 1,
        },
    ]


def test_features_scale_invariant_popularity():
    a = [RawProduct([2] * 30, 10, 5, 1000, 500, 0), RawProduct([6] * 30, 10, 5, 1000, 500, 0)]
    b = [RawProduct([20] * 30, 100, 50, 1000, 500, 0), RawProduct([60] * 30, 100, 50, 1000, 500, 0)]
    pa, pb = catalog_features(a), catalog_features(b)
    assert [r["popularity"] for r in pa] == pytest.approx([r["popularity"] for r in pb])
    assert pa[1]["popularity"] == pytest.approx(1.5)


def test_features_trend_and_never_sold():
    rising = RawProduct(list(np.linspace(1, 10, 30).round().astype(int)), 50, 5, 1000, 500, 0)
    never = RawProduct([0] * 30, 10, 5, 1000, 500, None)
    f = catalog_features([rising, never])
    assert f[0]["trend_slope"] > 0
    assert f[1]["days_since_last_sale"] == 90 and f[1]["popularity"] == 0


def test_rule_priorities():
    base = {
        "popularity": 2.0,
        "days_since_last_sale": 0,
        "stock_ratio": 0.5,
        "days_cover": 0.5,
        "trend_slope": 0,
    }
    assert rule_label(base) == "berisiko_habis"  # risiko habis mengalahkan laris
    assert rule_label({**base, "stock_ratio": 3, "days_cover": 10}) == "laris"
    assert rule_label({**base, "stock_ratio": 3, "days_cover": 10, "days_since_last_sale": 20}) == "lambat"


def test_classify_requires_token():
    c = TestClient(app)
    assert c.post("/ml/classify", json={"products": catalog()}).status_code == 401
    assert (
        c.post("/ml/classify", json={"products": catalog()}, headers={"X-Internal-Token": "salah"}).status_code == 401
    )


def test_classify_labels_and_reasons():
    c = TestClient(app)
    r = c.post("/ml/classify", json={"products": catalog()}, headers={"X-Internal-Token": TOKEN})
    assert r.status_code == 200, r.text
    body = r.json()
    got = {x["product_id"]: x for x in body["results"]}
    assert got["hot"]["label"] == "laris"
    assert got["risk"]["label"] == "berisiko_habis"
    assert got["slow"]["label"] == "lambat"
    assert got["ok1"]["label"] == "stabil"
    assert "Stok 2 (min. 10)" in got["risk"]["reason"]
    assert all(0 <= x["confidence"] <= 1 for x in body["results"])
    assert body["model_version"].startswith("product-classifier-")


def test_classify_validation():
    c = TestClient(app)
    bad = [{**catalog()[0], "daily_units": [1, 2, 3]}]  # terlalu pendek
    assert c.post("/ml/classify", json={"products": bad}, headers={"X-Internal-Token": TOKEN}).status_code == 422
    assert c.post("/ml/classify", json={"products": []}, headers={"X-Internal-Token": TOKEN}).status_code == 422
