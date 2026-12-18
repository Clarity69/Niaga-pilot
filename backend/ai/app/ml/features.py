"""Feature engineering produk. Dipakai SAMA PERSIS saat training (data sintetis) dan inferensi
(data nyata), sehingga tidak ada selisih perhitungan antara keduanya."""

from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

FEATURES = [
    "avg_daily_7",  # rata-rata unit/hari 7 hari terakhir
    "avg_daily_30",  # rata-rata unit/hari 30 hari terakhir
    "trend_slope",  # kemiringan garis tren harian ÷ rata-rata (perubahan relatif per hari)
    "stock_ratio",  # stok ÷ min_stock
    "days_cover",  # stok ÷ rata-rata harian 30 hari (perkiraan hari sampai habis)
    "days_since_last_sale",
    "margin",  # (harga − modal) ÷ harga
    "daily_cv",  # variasi harian: simpangan baku ÷ rata-rata
    "popularity",  # rata-rata 30 hari ÷ rata-rata seluruh katalog (tidak bergantung skala usaha)
    "zero_days_7",  # jumlah hari tanpa penjualan dalam 7 hari terakhir
]

NEVER_SOLD_DAYS = 90  # nilai pengganti bila tidak pernah terjual / di atas 90 hari
MAX_COVER = 60.0


@dataclass(frozen=True)
class RawProduct:
    daily_units: Sequence[int]
    stock: int
    min_stock: int
    price: float
    cost: float
    days_since_last_sale: int | None


def _base_features(p: RawProduct) -> dict[str, float]:
    units = np.asarray(p.daily_units[-30:], dtype=float)
    avg7 = float(units[-7:].mean())
    avg30 = float(units.mean())
    slope = float(np.polyfit(np.arange(len(units)), units, 1)[0]) if units.any() else 0.0
    std = float(units.std())
    return {
        "avg_daily_7": avg7,
        "avg_daily_30": avg30,
        "trend_slope": float(np.clip(slope / max(avg30, 0.5), -0.2, 0.2)),
        "stock_ratio": float(np.clip(p.stock / max(p.min_stock, 1), 0, 10)),
        "days_cover": float(min(p.stock / avg30, MAX_COVER)) if avg30 > 0 else MAX_COVER,
        "days_since_last_sale": float(
            NEVER_SOLD_DAYS if p.days_since_last_sale is None else min(p.days_since_last_sale, NEVER_SOLD_DAYS)
        ),
        "margin": float(np.clip((p.price - p.cost) / p.price, -1, 1)) if p.price > 0 else 0.0,
        "daily_cv": float(np.clip(std / avg30, 0, 5)) if avg30 > 0 else 0.0,
        "zero_days_7": float((units[-7:] == 0).sum()),
    }


def catalog_features(products: Sequence[RawProduct]) -> list[dict[str, float]]:
    """Hitung fitur untuk satu katalog (satu usaha). Popularitas relatif terhadap katalog ini."""
    rows = [_base_features(p) for p in products]
    mean30 = float(np.mean([r["avg_daily_30"] for r in rows])) if rows else 0.0
    for r in rows:
        r["popularity"] = float(np.clip(r["avg_daily_30"] / mean30, 0, 10)) if mean30 > 0 else 0.0
    return rows


def to_matrix(rows: Sequence[dict[str, float]]) -> np.ndarray:
    return np.array([[r[f] for f in FEATURES] for r in rows], dtype=float)
