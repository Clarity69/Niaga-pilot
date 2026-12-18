"""Training model klasifikasi produk.

    python -m app.ml.train [--demo PATH_JSON]

1. Bangun dataset sintetis berlabel (aturan + noise), bagi 80/20 (stratified).
2. Bandingkan RandomForest vs GradientBoosting dengan 5-fold CV (macro-F1).
3. Latih model terbaik pada data latih, evaluasi pada data uji yang tidak pernah dilihat,
   dan pada data uji "bergeser" (seed & parameter generator berbeda, tanpa noise label).
4. Simpan models/product_classifier.joblib + models/metrics.json + ML_REPORT.md.
--demo: (opsional) JSON hasil `product_sales_series` dari data demo, untuk membandingkan
prediksi model dengan aturan pada produk demo.
"""

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path

import joblib
import numpy as np
import sklearn
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split

from .dataset import build_dataset
from .features import FEATURES, RawProduct, catalog_features, to_matrix
from .labels import LABELS, T, rule_label
from .synth import SynthParams

ROOT = Path(__file__).resolve().parents[2]
MODEL_PATH = ROOT / "models" / "product_classifier.joblib"
METRICS_PATH = ROOT / "models" / "metrics.json"
REPORT_PATH = ROOT / "ML_REPORT.md"
SEED = 2026
N_CATALOGS = 300


def candidates() -> dict[str, object]:
    return {
        "RandomForest": RandomForestClassifier(
            # Dibatasi agar artefak kecil (±0,4 MB) tanpa menurunkan macro-F1 (diuji: 200 pohon
            # tanpa batas kedalaman = 4,4 MB dengan F1 setara).
            n_estimators=60,
            max_depth=8,
            min_samples_leaf=10,
            class_weight="balanced",
            random_state=SEED,
            n_jobs=-1,
        ),
        "GradientBoosting": GradientBoostingClassifier(
            n_estimators=150, max_depth=3, learning_rate=0.1, random_state=SEED
        ),
    }


def evaluate(model, X: np.ndarray, y: np.ndarray) -> dict:
    pred = model.predict(X)
    rep = classification_report(y, pred, labels=LABELS, output_dict=True, zero_division=0)
    return {
        "accuracy": round(float(accuracy_score(y, pred)), 4),
        "macro_f1": round(float(f1_score(y, pred, labels=LABELS, average="macro")), 4),
        "per_class": {
            lab: {k: round(float(rep[lab][k]), 4) for k in ("precision", "recall", "f1-score", "support")}
            for lab in LABELS
        },
        "confusion_matrix": confusion_matrix(y, pred, labels=LABELS).tolist(),
        "n": int(len(y)),
    }


def demo_check(model, path: Path) -> list[dict]:
    rows = json.loads(path.read_text())
    raws = [
        RawProduct(
            r["daily_units"],
            r["stock"],
            r["min_stock"],
            float(r["price"]),
            float(r["cost"]),
            r["days_since_last_sale"],
        )
        for r in rows
    ]
    feats = catalog_features(raws)
    pred = model.predict(to_matrix(feats))
    proba = model.predict_proba(to_matrix(feats)).max(axis=1)
    return [
        {
            "name": r["name"],
            "rule": rule_label(f),
            "model": str(p),
            "confidence": round(float(c), 2),
        }
        for r, f, p, c in zip(rows, feats, pred, proba, strict=True)
    ]


def fmt_pct(x: float) -> str:
    return f"{x * 100:.1f}".replace(".", ",") + "%"


def write_report(m: dict) -> None:
    best = m["best_model"]
    lines = [
        "# Laporan Model Klasifikasi Produk",
        "",
        f"_Dibuat otomatis oleh `python -m app.ml.train` pada {m['trained_at']}. scikit-learn {m['sklearn_version']}._",
        "",
        "> **Catatan kejujuran:** seluruh data latih dan uji adalah **data sintetis**. Label dibuat dari "
        "aturan bisnis yang ditambah noise, sehingga metrik di bawah mengukur seberapa baik model "
        "meniru aturan tersebut, **bukan** akurasi terhadap perilaku pasar sungguhan. Validasi dengan "
        "data dan penilaian pemilik UMKM nyata diperlukan sebelum dipakai di luar demo.",
        "",
        "## Tujuan",
        "",
        "Mengelompokkan setiap produk aktif menjadi `laris`, `stabil`, `lambat`, atau `berisiko_habis` "
        "sebagai salah satu tool AI agent (`classify_products`) dan badge di halaman Produk.",
        "",
        "## Fitur (dihitung dari 30 hari terakhir)",
        "",
        "| Fitur | Arti |",
        "| --- | --- |",
        "| `avg_daily_7`, `avg_daily_30` | Rata-rata unit terjual per hari |",
        "| `trend_slope` | Kemiringan tren harian ÷ rata-rata (perubahan relatif per hari) |",
        "| `stock_ratio` | Stok ÷ stok minimum |",
        "| `days_cover` | Stok ÷ rata-rata harian (perkiraan hari sampai habis) |",
        "| `days_since_last_sale` | Hari sejak terakhir terjual (maks. 90) |",
        "| `margin` | (Harga − modal) ÷ harga |",
        "| `daily_cv` | Variasi penjualan harian (simpangan baku ÷ rata-rata) |",
        "| `popularity` | Rata-rata 30 hari ÷ rata-rata katalog (tidak bergantung skala usaha) |",
        "| `zero_days_7` | Jumlah hari tanpa penjualan dalam 7 hari terakhir |",
        "",
        "Fitur dihitung oleh kode Python yang sama (`app/ml/features.py`) saat training maupun inferensi.",
        "",
        "## Aturan label (urut prioritas)",
        "",
        f"1. `berisiko_habis`: popularitas ≥ {T['risk_min_popularity']}, terjual dalam "
        f"{T['risk_max_days_since']} hari terakhir, dan stok ≤ minimum **atau** cukup ≤ "
        f"{T['risk_days_cover']} hari.",
        f"2. `lambat`: tidak terjual ≥ {T['slow_days_since']} hari **atau** popularitas < {T['slow_popularity']}.",
        f"3. `laris`: popularitas ≥ {T['hot_popularity']} dan tren ≥ {T['hot_min_trend']}/hari.",
        "4. `stabil`: selain itu.",
        "",
        "Noise: setiap ambang digeser acak ±10% per sampel, lalu 3% label dibalik acak "
        "(meniru pelabelan manusia yang tidak selalu konsisten).",
        "",
        "## Data",
        "",
        f"- {m['dataset']['n_catalogs']} katalog sintetis (15–60 produk per katalog), "
        f"total {m['dataset']['n_samples']} produk; pembagian latih/uji 80/20 stratified.",
        f"- Distribusi label: {', '.join(f'`{k}` {v}' for k, v in m['dataset']['label_counts'].items())}.",
        "- Uji bergeser: 100 katalog dari seed berbeda dengan skala penjualan ±2,7× lebih besar, "
        "lebih banyak produk mati/kehabisan stok, dan **tanpa noise label** (mengukur seberapa dekat "
        "model dengan aturan aslinya pada distribusi yang tidak dilihat saat training).",
        "",
        "## Perbandingan model (5-fold CV pada data latih, macro-F1)",
        "",
        "| Model | Macro-F1 rata-rata | Simpangan baku |",
        "| --- | --- | --- |",
    ]
    for name, cv in m["cv"].items():
        lines.append(f"| {name}{' **(dipilih)**' if name == best else ''} | {cv['mean']:.4f} | {cv['std']:.4f} |")
    for title, key in (
        ("Data uji (20%, tidak dilihat saat training)", "test"),
        ("Data uji bergeser (tanpa noise label)", "shifted"),
    ):
        ev = m[key]
        lines += [
            "",
            f"## {title}",
            "",
            f"Akurasi **{fmt_pct(ev['accuracy'])}**, macro-F1 **{ev['macro_f1']:.4f}** (n = {ev['n']}).",
            "",
            "| Kelas | Precision | Recall | F1 | Support |",
            "| --- | --- | --- | --- | --- |",
        ]
        for lab in LABELS:
            pc = ev["per_class"][lab]
            lines.append(
                f"| `{lab}` | {pc['precision']:.3f} | {pc['recall']:.3f} | {pc['f1-score']:.3f} | "
                f"{int(pc['support'])} |"
            )
        lines += [
            "",
            "Confusion matrix (baris = label sebenarnya, kolom = prediksi):",
            "",
            "| | " + " | ".join(f"`{x}`" for x in LABELS) + " |",
            "| --- |" + " --- |" * len(LABELS),
        ]
        for lab, row in zip(LABELS, ev["confusion_matrix"], strict=True):
            lines.append(f"| `{lab}` | " + " | ".join(str(v) for v in row) + " |")
    lines += [
        "",
        "Batas atas akurasi pada data uji pertama ±97% karena 3% labelnya sengaja dibalik acak, "
        "ditambah ambang yang diacak ±10%: sampel yang berada tepat di sekitar ambang memang ambigu.",
        "",
        "## Kepentingan fitur",
        "",
        "| Fitur | Kepentingan |",
        "| --- | --- |",
    ]
    for f, v in m["feature_importance"].items():
        lines.append(f"| `{f}` | {v:.3f} |")
    if m.get("demo"):
        agree = sum(d["rule"] == d["model"] for d in m["demo"])
        lines += [
            "",
            "## Pemeriksaan pada data demo (Hugo Rumah Arem Arem)",
            "",
            f"Prediksi model sama dengan aturan pada **{agree} dari {len(m['demo'])}** produk demo "
            "(data demo dibuat oleh generator terpisah, `supabase/seed/generate.py`).",
            "",
            "| Produk | Aturan | Model | Keyakinan |",
            "| --- | --- | --- | --- |",
        ]
        for d in sorted(m["demo"], key=lambda d: (LABELS.index(d["model"]), d["name"])):
            mark = "" if d["rule"] == d["model"] else " ⚠"
            lines.append(f"| {d['name']} | `{d['rule']}` | `{d['model']}`{mark} | {d['confidence']:.2f} |")
    lines += [
        "",
        "## Keterbatasan",
        "",
        "- Data sintetis; pola musiman (Lebaran, Natal) dan promo belum dimodelkan.",
        "- Fitur popularitas relatif terhadap katalog, sehingga klasifikasi harus dijalankan untuk "
        "seluruh katalog aktif sekaligus (endpoint `/ml/classify` menerima seluruh katalog).",
        "- Artefak `.joblib` terikat pada versi scikit-learn yang tercatat di atas.",
        "",
    ]
    REPORT_PATH.write_text("\n".join(lines))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--demo", type=Path, help="JSON product_sales_series dari data demo")
    args = ap.parse_args()

    X, y = build_dataset(SEED, N_CATALOGS)
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, stratify=y, random_state=SEED)
    shifted_prm = SynthParams(scale_mu=np.log(8.0), scale_sigma=0.8, p_dead=0.15, p_stockout=0.18)
    X_sh, y_sh = build_dataset(SEED + 99, 100, shifted_prm, threshold_noise=False, flip_rate=0.0)

    cv = StratifiedKFold(5, shuffle=True, random_state=SEED)
    cv_scores = {}
    for name, model in candidates().items():
        s = cross_val_score(model, X_tr, y_tr, cv=cv, scoring="f1_macro", n_jobs=1)
        cv_scores[name] = {"mean": round(float(s.mean()), 4), "std": round(float(s.std()), 4)}
        print(f"CV {name}: macro-F1 {s.mean():.4f} ± {s.std():.4f}")
    best = max(cv_scores, key=lambda k: cv_scores[k]["mean"])
    model = candidates()[best].fit(X_tr, y_tr)

    importances = getattr(model, "feature_importances_", np.zeros(len(FEATURES)))
    trained_at = datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")
    version = f"product-classifier-{best.lower()}-{datetime.now(UTC):%Y%m%d}"
    labels, counts = np.unique(y, return_counts=True)
    metrics = {
        "model_version": version,
        "best_model": best,
        "trained_at": trained_at,
        "sklearn_version": sklearn.__version__,
        "dataset": {
            "n_catalogs": N_CATALOGS,
            "n_samples": int(len(y)),
            "label_counts": {str(k): int(v) for k, v in zip(labels, counts, strict=True)},
        },
        "cv": cv_scores,
        "test": evaluate(model, X_te, y_te),
        "shifted": evaluate(model, X_sh, y_sh),
        "feature_importance": dict(
            sorted(
                ((f, round(float(v), 4)) for f, v in zip(FEATURES, importances, strict=True)),
                key=lambda x: -x[1],
            )
        ),
    }
    if args.demo:
        metrics["demo"] = demo_check(model, args.demo)

    MODEL_PATH.parent.mkdir(exist_ok=True)
    joblib.dump(
        {
            "model": model,
            "features": FEATURES,
            "labels": LABELS,
            "version": version,
            "sklearn_version": sklearn.__version__,
            "trained_at": trained_at,
        },
        MODEL_PATH,
        compress=3,
    )
    METRICS_PATH.write_text(json.dumps(metrics, indent=2, ensure_ascii=False))
    write_report(metrics)
    print(
        f"Terbaik: {best}. Uji: acc {metrics['test']['accuracy']}, macro-F1 {metrics['test']['macro_f1']}. "
        f"Bergeser: acc {metrics['shifted']['accuracy']}, macro-F1 {metrics['shifted']['macro_f1']}"
    )
    if args.demo:
        bad = [d for d in metrics["demo"] if d["rule"] != d["model"]]
        print(f"Demo: {len(metrics['demo']) - len(bad)}/{len(metrics['demo'])} sesuai aturan", bad)
    print(f"Model: {MODEL_PATH} ({MODEL_PATH.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
