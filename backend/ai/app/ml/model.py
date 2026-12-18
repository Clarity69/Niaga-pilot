"""Inferensi model klasifikasi: memuat artefak .joblib sekali, lalu memprediksi seluruh katalog."""

import logging
from functools import lru_cache
from pathlib import Path
from typing import Any

import sklearn

from .features import RawProduct, catalog_features, to_matrix
from .schemas import Classification, ProductSeries

log = logging.getLogger(__name__)
MODEL_PATH = Path(__file__).resolve().parents[2] / "models" / "product_classifier.joblib"


@lru_cache(maxsize=1)
def load_artifact() -> dict[str, Any]:
    import joblib

    art = joblib.load(MODEL_PATH)
    if art["sklearn_version"] != sklearn.__version__:
        log.warning(
            "Model dilatih dengan scikit-learn %s, runtime %s",
            art["sklearn_version"],
            sklearn.__version__,
        )
    return art


def _num(x: float, digits: int = 1) -> str:
    """Angka format Indonesia: 4,2 (bukan 4.2)."""
    s = f"{x:.{digits}f}".rstrip("0").rstrip(".") if digits else f"{x:.0f}"
    return s.replace(".", ",")


def explain(label: str, p: ProductSeries, f: dict[str, float]) -> str:
    """Alasan singkat berbasis angka (dipakai UI dan agent, agar keputusan bisa dijelaskan)."""
    if label == "berisiko_habis":
        if p.stock == 0:
            return f"Stok habis, padahal rata-rata laku {_num(f['avg_daily_30'])}/hari dalam 30 hari terakhir."
        return (
            f"Stok {p.stock} (min. {p.min_stock}), cukup ±{_num(f['days_cover'])} hari dengan rata-rata "
            f"laku {_num(f['avg_daily_30'])}/hari."
        )
    if label == "lambat":
        if p.days_since_last_sale is None or f["days_since_last_sale"] >= 90:
            return "Tidak terjual dalam 90 hari terakhir."
        if f["days_since_last_sale"] >= 7:
            return f"Terakhir terjual {int(f['days_since_last_sale'])} hari lalu; stok tersisa {p.stock}."
        return f"Hanya laku ±{_num(f['avg_daily_30'])}/hari, jauh di bawah rata-rata produk lain."
    if label == "laris":
        return (
            f"Laku {_num(f['avg_daily_7'])}/hari dalam 7 hari terakhir, {_num(f['popularity'])}× rata-rata produk lain."
        )
    return f"Penjualan stabil ±{_num(f['avg_daily_30'])}/hari; stok {p.stock} (min. {p.min_stock})."


def classify(products: list[ProductSeries]) -> tuple[str, list[Classification]]:
    art = load_artifact()
    model = art["model"]
    raws = [RawProduct(p.daily_units, p.stock, p.min_stock, p.price, p.cost, p.days_since_last_sale) for p in products]
    feats = catalog_features(raws)
    proba = model.predict_proba(to_matrix(feats))
    classes = [str(c) for c in model.classes_]
    results = []
    for p, f, row in zip(products, feats, proba, strict=True):
        i = int(row.argmax())
        label = classes[i]
        results.append(
            Classification(
                product_id=p.product_id,
                label=label,  # type: ignore[arg-type]
                confidence=round(float(row[i]), 3),
                probabilities={c: round(float(v), 3) for c, v in zip(classes, row, strict=True)},
                reason=explain(label, p, f),
                features={k: round(v, 3) for k, v in f.items()},
            )
        )
    return art["version"], results
