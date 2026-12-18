"""Generator katalog produk sintetis untuk melatih model klasifikasi.

Sengaja TERPISAH dari seed demo (supabase/seed): model dilatih pada ribuan katalog acak dengan
pola beragam (laris, musiman, menurun, mati, kehabisan stok), lalu diuji pada data demo.
Semua data fiktif; tidak ada data pribadi.
"""

from dataclasses import dataclass

import numpy as np

from .features import RawProduct


@dataclass(frozen=True)
class SynthParams:
    scale_mu: float = np.log(3.0)  # skala penjualan usaha (log-normal)
    scale_sigma: float = 0.6
    rate_sigma: float = 1.0  # sebaran popularitas antarproduk dalam satu katalog
    p_dead: float = 0.10  # produk berhenti laku
    p_rare: float = 0.08  # produk sangat jarang laku
    p_stockout: float = 0.12  # produk kehabisan / hampir habis stok
    trend_sd: float = 0.012  # perubahan relatif harian
    days: int = 30


def _product(rng: np.random.Generator, scale: float, prm: SynthParams) -> RawProduct:
    n = prm.days
    rate = scale * rng.lognormal(0.0, prm.rate_sigma)
    kind = rng.choice(
        ["normal", "dead", "rare", "stockout"],
        p=[
            1 - prm.p_dead - prm.p_rare - prm.p_stockout,
            prm.p_dead,
            prm.p_rare,
            prm.p_stockout,
        ],
    )
    if kind == "rare":
        rate = scale * rng.uniform(0.005, 0.12)

    t = np.arange(n)
    trend = np.clip(1 + rng.normal(0, prm.trend_sd) * (t - n / 2), 0.05, None)
    weekend = np.where((t + rng.integers(7)) % 7 >= 5, rng.uniform(1.1, 1.6), 1.0)
    lam = rate * trend * weekend
    k = rng.uniform(1.0, 6.0)  # overdispersi (gamma-Poisson)
    units = rng.poisson(rng.gamma(k, lam / k)).astype(int)

    extra_dead_days = 0
    if kind == "dead":
        stop = int(rng.integers(8, 45))  # berhenti laku `stop` hari lalu
        if stop >= n:
            units[:] = 0
            extra_dead_days = stop
        else:
            units[n - stop :] = 0

    avg = max(float(units.mean()), rate, 0.05)
    min_stock = max(1, int(round(avg * rng.uniform(1.2, 3.5))))
    if kind == "stockout":
        empty_days = int(rng.integers(0, 9))
        if empty_days > 0:
            units[n - empty_days :] = 0
            stock = 0
        else:
            stock = int(rng.integers(0, max(min_stock, 1) + 1))
    else:
        stock = int(round(avg * rng.uniform(0.8, 10.0)))

    nz = np.flatnonzero(units)
    if nz.size:
        days_since: int | None = int(n - 1 - nz[-1])
    elif extra_dead_days:
        days_since = extra_dead_days
    else:
        days_since = None if rng.random() < 0.3 else int(rng.integers(n, 120))

    price = float(rng.choice([3000, 5000, 8000, 12000, 15000, 25000, 45000, 75000, 150000]))
    cost = price * (1 - rng.uniform(0.15, 0.6))
    return RawProduct(units.tolist(), stock, min_stock, price, cost, days_since)


def generate_catalog(rng: np.random.Generator, prm: SynthParams, size: int | None = None) -> list[RawProduct]:
    scale = rng.lognormal(prm.scale_mu, prm.scale_sigma)
    n_products = size or int(rng.integers(15, 61))
    return [_product(rng, scale, prm) for _ in range(n_products)]
