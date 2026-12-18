"""Aturan pelabelan data sintetis. Model belajar meniru aturan ini dari fitur (dengan noise),
sehingga keputusan tetap konsisten tetapi lebih halus di sekitar ambang dibanding if-else kaku."""

import numpy as np

LABELS = ["laris", "stabil", "lambat", "berisiko_habis"]

# Ambang dasar (didokumentasikan di ML_REPORT.md)
T = {
    "risk_min_popularity": 0.3,  # produk harus masih dicari pembeli
    "risk_max_days_since": 14,
    "risk_stock_ratio": 1.0,  # stok ≤ minimum
    "risk_days_cover": 1.5,  # atau stok cukup ≤ 1,5 hari
    "slow_days_since": 14,  # tidak terjual ≥ 14 hari
    "slow_popularity": 0.15,  # atau < 15% rata-rata katalog
    "hot_popularity": 1.5,  # ≥ 1,5× rata-rata katalog
    "hot_min_trend": -0.02,  # dan tidak sedang turun tajam
}


def rule_label(f: dict[str, float], rng: np.random.Generator | None = None) -> str:
    """Label menurut aturan. Bila `rng` diberikan, setiap ambang digeser acak ±10% (noise aturan)."""

    def t(key: str) -> float:
        return T[key] * (rng.uniform(0.9, 1.1) if rng is not None else 1.0)

    if (
        f["popularity"] >= t("risk_min_popularity")
        and f["days_since_last_sale"] <= t("risk_max_days_since")
        and (f["stock_ratio"] <= t("risk_stock_ratio") or f["days_cover"] <= t("risk_days_cover"))
    ):
        return "berisiko_habis"
    if f["days_since_last_sale"] >= t("slow_days_since") or f["popularity"] < t("slow_popularity"):
        return "lambat"
    if f["popularity"] >= t("hot_popularity") and f["trend_slope"] >= t("hot_min_trend"):
        return "laris"
    return "stabil"
