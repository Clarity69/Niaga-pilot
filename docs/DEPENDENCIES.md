# Dependensi Utama & Lisensi

Daftar ini dipakai untuk README dan pitch deck (wajib menurut guidebook). Diperbarui setiap fase.

| Paket                     | App      | Kegunaan                | Lisensi      |
| ------------------------- | -------- | ----------------------- | ------------ |
| React                     | web      | UI                      | MIT          |
| Vite                      | web      | Build tool & dev server | MIT          |
| Tailwind CSS              | web      | Styling                 | MIT          |
| React Router              | web      | Routing                 | MIT          |
| @supabase/supabase-js | web, api | Auth & Realtime (web); verifikasi JWT & query service role (api) | MIT |
| lucide-react              | web      | Ikon                    | ISC          |
| Recharts | web | Grafik dashboard | MIT |
| Leaflet | web | Peta sebaran pelanggan | BSD-2-Clause |
| OpenStreetMap (tile) | web | Peta dasar, atribusi ditampilkan di peta | Data ODbL 1.0; tile sesuai Tile Usage Policy OSMF |
| Plus Jakarta Sans         | web      | Font (Google Fonts)     | SIL OFL 1.1  |
| Express                   | api      | HTTP server             | MIT          |
| zod                       | api      | Validasi input & env    | MIT          |
| helmet                    | api      | Header keamanan         | MIT          |
| cors                      | api      | CORS                    | MIT          |
| PDFKit | api | Membuat laporan PDF | MIT |
| TypeScript                | web, api | Bahasa                  | Apache-2.0   |
| ESLint, typescript-eslint | web, api | Linting                 | MIT          |
| Prettier                  | root     | Format kode             | MIT          |
| FastAPI                   | ai       | HTTP server             | MIT          |
| Uvicorn                   | ai       | ASGI server             | BSD-3-Clause |
| Pydantic                  | ai       | Validasi                | MIT          |
| httpx                     | ai       | HTTP client             | BSD-3-Clause |
| Ruff                      | ai       | Lint & format           | MIT          |
| pytest                    | ai       | Test                    | MIT          |
| scikit-learn | ai | Model klasifikasi produk (RandomForest) | BSD-3-Clause |
| NumPy | ai | Perhitungan fitur | BSD-3-Clause |
| joblib | ai | Simpan/muat artefak model | BSD-3-Clause |
| Faker | seed | Data sintetis (locale id_ID) | MIT |
| Data kasir Hugo Rumah Arem Arem | seed | Katalog & 186 transaksi asli (tanpa data pribadi), dipakai dengan izin pemilik usaha | Izin pemilik |
| PostgreSQL / Supabase | db | Database, Auth, Realtime, Storage | PostgreSQL License / Apache-2.0 |

> `react-leaflet` sengaja tidak dipakai: versi terbaru berlisensi Hippocratic-2.1 (bukan lisensi OSI). Peta memakai Leaflet langsung.
