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
| `20261222000009_raw_materials.sql`         | Bahan baku tidak bisa dijual                                                    |
| `20270101000010_pos_produksi.sql`          | Kasir, produksi, tutup hari, pesanan khusus, rencana produksi, pengaturan usaha |

Fungsi di migrasi 4–6 hanya boleh dipanggil `service_role` (Express).

Model akses: frontend (`authenticated`) hanya bisa **membaca** data bisnisnya sendiri; semua
penulisan lewat Express dengan service role. `anon` tidak punya akses tabel.

Menerapkan ke project lama yang sudah memakai migrasi 1 sampai 9: jalankan `20270101000010_pos_produksi.sql` saja, satu kali.

Menerapkan ke project baru: jalankan `semua-migrasi.sql` satu kali di SQL Editor. Berkas itu gabungan semua migrasi
dalam satu transaksi. Setelah mengubah migrasi, buat ulang dengan `node scripts/gabung-migrasi.mjs`.

Hak akses tabel dan fungsi ditulis eksplisit, jadi skema tetap berfungsi pada project Supabase yang tidak membuka tabel
baru ke Data API secara otomatis.

## Seed data demo (`seed/`)

Seluruh data sintetis, dibangkitkan `seed/generate.py`. Skenario yang sengaja dibuat: Arem Tuna Pedas Kemangi sering
habis, Arem Bukhari terlalu banyak dibuat, dan ada pesanan Snack Box untuk hari buka berikutnya.

```bash
node scripts/isi-demo.mjs --dry-run   # ringkasan saja
node scripts/isi-demo.mjs             # isi, atau kembalikan demo ke awal (minta konfirmasi)
```

Yang disentuh hanya usaha demo dan tiga akun demo. Cadangan kasir asli (`*.nexpos/`) tidak boleh masuk repositori.

## Mencoba di komputer sendiri (opsional)

Dengan Docker dan [Supabase CLI](https://supabase.com/docs/guides/local-development): `supabase start` dari folder utama,
lalu isi `siapkan.mjs` dengan URL dan kunci lokal yang ditampilkannya.
