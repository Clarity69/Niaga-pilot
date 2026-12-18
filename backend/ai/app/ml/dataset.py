"""Membangun dataset berlabel dari katalog sintetis: fitur → label aturan (+ noise)."""

import numpy as np

from .features import catalog_features, to_matrix
from .labels import LABELS, rule_label
from .synth import SynthParams, generate_catalog


def build_dataset(
    seed: int,
    n_catalogs: int,
    prm: SynthParams | None = None,
    threshold_noise: bool = True,
    flip_rate: float = 0.03,
) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    prm = prm or SynthParams()
    rows: list[dict[str, float]] = []
    labels: list[str] = []
    for _ in range(n_catalogs):
        feats = catalog_features(generate_catalog(rng, prm))
        for f in feats:
            lab = rule_label(f, rng if threshold_noise else None)
            if flip_rate and rng.random() < flip_rate:  # label noise: pelabelan manusia tidak selalu konsisten
                lab = str(rng.choice([x for x in LABELS if x != lab]))
            rows.append(f)
            labels.append(lab)
    return to_matrix(rows), np.array(labels)
