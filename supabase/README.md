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

## Seed data sintetis (`seed/`)

```bash
cd supabase/seed
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python generate.py --dry-run   # cek skenario tanpa menyentuh database
.venv/bin/python generate.py             # reset + isi ulang data demo
```

Membaca `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` dari `backend/api/.env`.
Menjalankan ulang = **reset data demo** (aman, akun demo dipertahankan) — boleh dilakukan
setelah _freeze_ sesuai guidebook.

Skenario demo yang dibangkitkan: 2 produk laris (Amplang, Brownies) kehabisan stok di
minggu terakhir sehingga omzet 7 hari terakhir turun; 3 produk lambat terjual >3 minggu.
Semua nama, nomor telepon, dan koordinat adalah fiktif.
