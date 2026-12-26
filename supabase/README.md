# supabase/

## Migrasi (`migrations/`)

| File                                       | Isi                                                                             |
| ------------------------------------------ | ------------------------------------------------------------------------------- |
| `20261218000001_schema.sql`                | 16 tabel, enum, index, trigger `updated_at`                                     |
| `20261218000002_rls_realtime_storage.sql`  | RLS (frontend hanya SELECT data bisnisnya), Realtime, bucket `reports`          |
| `20261218000003_private_helpers.sql`       | Helper RLS dipindah ke schema `private` (tidak diekspos REST)                   |
| `20261219000004_sales_stock_functions.sql` | `create_sale`, `record_stock_movement`, `effective_price` (atomik, kunci baris) |
| `20261219000005_analytics_functions.sql`   | `analytics_*` untuk Dashboard, Peta & tool agent (periode rolling, zona WITA)   |
| `20261220000006_product_sales_series.sql`  | Deret penjualan harian per produk, input model klasifikasi                      |
| `20261220000007_agent_state.sql`           | `agent_runs.state`: transkrip LLM untuk melanjutkan run setelah persetujuan     |
| `20261221000008_pending_action_result.sql` | `pending_actions.result/executed_at`: hasil eksekusi aksi yang disetujui        |

Fungsi di migrasi 4–6 hanya boleh dipanggil `service_role` (Express).

Model akses: frontend (`authenticated`) hanya bisa **membaca** data bisnisnya sendiri; semua
penulisan lewat Express dengan service role. `anon` tidak punya akses tabel.

Menerapkan ke project baru: jalankan file berurutan di SQL Editor Supabase, atau
`psql "$SUPABASE_DB_URL" -f <file>` untuk setiap file.

## Seed data demo (`seed/`)

Data demo **seluruhnya sintetis** untuk usaha fiktif **Warung Arem Bu Sari (Bontang)**:

| Jenis                                    | Isi                                                                                                         |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Dasar** (`seed/data/sintetis_pos.json`) | 18 produk dan 233 transaksi 1–24 Des 2026 (toko tutup hari Minggu), dibuat oleh `seed/make_synthetic.py`. |
| **Dilengkapi**                           | Satuan, stok minimum, 1 bahan baku, 4 _supplier_, 150 pelanggan.                                            |
| **Tambahan**                             | Riwayat sebelum data dasar (total 90 hari) dan hari-hari setelahnya, plus skenario demo.                    |

Transaksi dasar digeser per **minggu utuh** agar selalu berada dekat hari _seed_ dijalankan
(hari dalam seminggu tetap sama).

Skenario demo: 2 arem-arem terlaris (Ayam Suwir, Tongkol Balado) kehabisan stok beberapa hari
terakhir karena kiriman mitra terlambat, sehingga omzet 7 hari terakhir turun; 2 minuman tidak
terjual lebih dari 3 minggu.

Semua nama usaha, orang, kontak, dan akun demo adalah fiktif (Faker `id_ID`).

```bash
cd supabase/seed
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
python3 make_synthetic.py                # (opsional) buat ulang data/sintetis_pos.json
.venv/bin/python generate.py --dry-run   # cek skenario tanpa menyentuh database
.venv/bin/python generate.py             # reset + isi ulang data demo
```

Membaca `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` dari `backend/api/.env`.
Menjalankan ulang = **reset data demo** (aman, akun demo dipertahankan) — boleh dilakukan
setelah _freeze_ sesuai guidebook.
