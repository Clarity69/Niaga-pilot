# Laporan Model Klasifikasi Produk

_Dibuat otomatis oleh `python -m app.ml.train` pada 2026-12-18 13:15 UTC. scikit-learn 1.10.0._

> **Catatan kejujuran:** seluruh data latih dan uji adalah **data sintetis**. Label dibuat dari aturan bisnis yang ditambah noise, sehingga metrik di bawah mengukur seberapa baik model meniru aturan tersebut, **bukan** akurasi terhadap perilaku pasar sungguhan. Validasi dengan data dan penilaian pemilik UMKM nyata diperlukan sebelum dipakai di luar demo.

## Tujuan

Mengelompokkan setiap produk aktif menjadi `laris`, `stabil`, `lambat`, atau `berisiko_habis` sebagai salah satu tool AI agent (`classify_products`) dan badge di halaman Produk.

## Fitur (dihitung dari 30 hari terakhir)

| Fitur | Arti |
| --- | --- |
| `avg_daily_7`, `avg_daily_30` | Rata-rata unit terjual per hari |
| `trend_slope` | Kemiringan tren harian ÷ rata-rata (perubahan relatif per hari) |
| `stock_ratio` | Stok ÷ stok minimum |
| `days_cover` | Stok ÷ rata-rata harian (perkiraan hari sampai habis) |
| `days_since_last_sale` | Hari sejak terakhir terjual (maks. 90) |
| `margin` | (Harga − modal) ÷ harga |
| `daily_cv` | Variasi penjualan harian (simpangan baku ÷ rata-rata) |
| `popularity` | Rata-rata 30 hari ÷ rata-rata katalog (tidak bergantung skala usaha) |
| `zero_days_7` | Jumlah hari tanpa penjualan dalam 7 hari terakhir |

Fitur dihitung oleh kode Python yang sama (`app/ml/features.py`) saat training maupun inferensi.

## Aturan label (urut prioritas)

1. `berisiko_habis`: popularitas ≥ 0.3, terjual dalam 14 hari terakhir, dan stok ≤ minimum **atau** cukup ≤ 1.5 hari.
2. `lambat`: tidak terjual ≥ 14 hari **atau** popularitas < 0.15.
3. `laris`: popularitas ≥ 1.5 dan tren ≥ -0.02/hari.
4. `stabil`: selain itu.

Noise: setiap ambang digeser acak ±10% per sampel, lalu 3% label dibalik acak (meniru pelabelan manusia yang tidak selalu konsisten).

## Data

- 300 katalog sintetis (15–60 produk per katalog), total 11208 produk; pembagian latih/uji 80/20 stratified.
- Distribusi label: `berisiko_habis` 2197, `lambat` 2409, `laris` 1439, `stabil` 5163.
- Uji bergeser: 100 katalog dari seed berbeda dengan skala penjualan ±2,7× lebih besar, lebih banyak produk mati/kehabisan stok, dan **tanpa noise label** (mengukur seberapa dekat model dengan aturan aslinya pada distribusi yang tidak dilihat saat training).

## Perbandingan model (5-fold CV pada data latih, macro-F1)

| Model | Macro-F1 rata-rata | Simpangan baku |
| --- | --- | --- |
| RandomForest **(dipilih)** | 0.9255 | 0.0074 |
| GradientBoosting | 0.9199 | 0.0092 |

## Data uji (20%, tidak dilihat saat training)

Akurasi **93,2%**, macro-F1 **0.9257** (n = 2242).

| Kelas | Precision | Recall | F1 | Support |
| --- | --- | --- | --- | --- |
| `laris` | 0.863 | 0.917 | 0.889 | 288 |
| `stabil` | 0.953 | 0.924 | 0.939 | 1033 |
| `lambat` | 0.946 | 0.948 | 0.947 | 482 |
| `berisiko_habis` | 0.916 | 0.941 | 0.928 | 439 |

Confusion matrix (baris = label sebenarnya, kolom = prediksi):

| | `laris` | `stabil` | `lambat` | `berisiko_habis` |
| --- | --- | --- | --- | --- |
| `laris` | 264 | 18 | 3 | 3 |
| `stabil` | 31 | 955 | 16 | 31 |
| `lambat` | 3 | 18 | 457 | 4 |
| `berisiko_habis` | 8 | 11 | 7 | 413 |

## Data uji bergeser (tanpa noise label)

Akurasi **98,6%**, macro-F1 **0.9858** (n = 3904).

| Kelas | Precision | Recall | F1 | Support |
| --- | --- | --- | --- | --- |
| `laris` | 0.964 | 1.000 | 0.982 | 459 |
| `stabil` | 0.994 | 0.976 | 0.985 | 1572 |
| `lambat` | 0.993 | 0.991 | 0.992 | 969 |
| `berisiko_habis` | 0.978 | 0.992 | 0.985 | 904 |

Confusion matrix (baris = label sebenarnya, kolom = prediksi):

| | `laris` | `stabil` | `lambat` | `berisiko_habis` |
| --- | --- | --- | --- | --- |
| `laris` | 459 | 0 | 0 | 0 |
| `stabil` | 12 | 1534 | 6 | 20 |
| `lambat` | 0 | 9 | 960 | 0 |
| `berisiko_habis` | 5 | 1 | 1 | 897 |

Batas atas akurasi pada data uji pertama ±97% karena 3% labelnya sengaja dibalik acak, ditambah ambang yang diacak ±10%: sampel yang berada tepat di sekitar ambang memang ambigu.

## Kepentingan fitur

| Fitur | Kepentingan |
| --- | --- |
| `popularity` | 0.355 |
| `stock_ratio` | 0.199 |
| `avg_daily_30` | 0.103 |
| `days_cover` | 0.102 |
| `avg_daily_7` | 0.081 |
| `zero_days_7` | 0.061 |
| `trend_slope` | 0.035 |
| `days_since_last_sale` | 0.033 |
| `daily_cv` | 0.030 |
| `margin` | 0.003 |

## Pemeriksaan pada data demo (Hugo Rumah Arem Arem)

Prediksi model sama dengan aturan pada **27 dari 27** produk demo (data demo dibuat oleh generator terpisah, `supabase/seed/generate.py`).

| Produk | Aturan | Model | Keyakinan |
| --- | --- | --- | --- |
| Arem Daging Kreni | `laris` | `laris` | 0.95 |
| Arem Hati Sapi | `laris` | `laris` | 0.69 |
| Arem Mie | `laris` | `laris` | 0.89 |
| Air Mineral | `stabil` | `stabil` | 0.77 |
| Americano | `stabil` | `stabil` | 0.79 |
| Hugo Latte | `stabil` | `stabil` | 0.76 |
| Jasmine Tea | `stabil` | `stabil` | 0.74 |
| Snack Box | `stabil` | `stabil` | 0.76 |
| Tahu Kribo | `stabil` | `stabil` | 0.92 |
| Aren Coffee | `lambat` | `lambat` | 0.96 |
| Butterscotch Coffee | `lambat` | `lambat` | 0.95 |
| Butterscotch Sea Salt Caramel | `lambat` | `lambat` | 0.97 |
| Caramel Coffee | `lambat` | `lambat` | 0.97 |
| Choco Latte | `lambat` | `lambat` | 0.95 |
| Hazelnut Coffee | `lambat` | `lambat` | 0.98 |
| Hugo Coffee | `lambat` | `lambat` | 0.95 |
| Leci Tea | `lambat` | `lambat` | 0.98 |
| Lemon Tea | `lambat` | `lambat` | 0.95 |
| Matcha Latte | `lambat` | `lambat` | 0.95 |
| Pandan Coffee | `lambat` | `lambat` | 0.95 |
| Pistachio Coffee | `lambat` | `lambat` | 0.98 |
| Red Velvet | `lambat` | `lambat` | 0.96 |
| Taro Latte | `lambat` | `lambat` | 0.93 |
| Thai Tea | `lambat` | `lambat` | 0.95 |
| Arem Ayam Gurih | `berisiko_habis` | `berisiko_habis` | 0.96 |
| Arem Bukhari | `berisiko_habis` | `berisiko_habis` | 0.95 |
| Arem Tuna Pedas | `berisiko_habis` | `berisiko_habis` | 0.95 |

## Keterbatasan

- Data sintetis; pola musiman (Lebaran, Natal) dan promo belum dimodelkan.
- Fitur popularitas relatif terhadap katalog, sehingga klasifikasi harus dijalankan untuk seluruh katalog aktif sekaligus (endpoint `/ml/classify` menerima seluruh katalog).
- Artefak `.joblib` terikat pada versi scikit-learn yang tercatat di atas.
