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

Data demo berbasis **data asli Hugo Rumah Arem Arem (Bontang)**, dipakai dengan izin pemilik usaha:

| Jenis                                | Isi                                                                                                                                                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Asli** (`seed/data/hugo_pos.json`) | Katalog 27 produk, harga jual, harga modal minuman, dan 155 transaksi kasir 1–14 Des 2026 (toko tutup hari Minggu). Diekstrak dari backup aplikasi kasir NEXPOS.                                  |
| **Dilengkapi**                       | Kategori yang kosong, perbaikan ejaan nama produk (mis. _Coffe_ → _Coffee_), SKU yang hilang, harga modal arem-arem & camilan yang tercatat 0, satuan, stok minimum, 3 _supplier_, 150 pelanggan. |
| **Sintetis**                         | Riwayat sebelum data asli (total 90 hari) dan hari-hari setelahnya, dibangkitkan dari keranjang belanja & jam ramai asli, plus skenario demo.                                                     |

Transaksi asli digeser per **minggu utuh** agar selalu berada di 7–14 hari terakhir saat _seed_
dijalankan (hari dalam seminggu tetap sama).

Skenario demo: 2 arem-arem terlaris (Ayam Gurih, Tuna Pedas) kehabisan stok beberapa hari
terakhir karena kiriman mitra terlambat, sehingga omzet 7 hari terakhir turun; minuman yang
dulu laku kini jarang/tidak terjual (sesuai data asli).

**Privasi:** data pribadi di backup (nama & PIN pengguna kasir, alamat, telepon, pesan struk)
tidak diekstrak. Backup aslinya tidak pernah di-_commit_ (`*.nexpos/` ada di `.gitignore`).
Pelanggan, kontak _supplier_, dan akun demo adalah fiktif (Faker `id_ID`).

```bash
cd supabase/seed
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
python3 extract_nexpos.py ../../NEXPOS_backup_xxx.nexpos   # (sekali) perbarui data/hugo_pos.json
.venv/bin/python generate.py --dry-run   # cek skenario tanpa menyentuh database
.venv/bin/python generate.py             # reset + isi ulang data demo
```

Membaca `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` dari `backend/api/.env`.
Menjalankan ulang = **reset data demo** (aman, akun demo dipertahankan) — boleh dilakukan
setelah _freeze_ sesuai guidebook.
