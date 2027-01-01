# NiagaPilot

**Kasir dengan _AI agent_ yang menyusun rencana produksi besok. _Agent_ menghitung dan mengusulkan, pemilik yang memutuskan.**

Usaha makanan rumahan seperti arem-arem dan kue harus menjawab satu pertanyaan setiap sore: **besok
buat berapa dari tiap varian?** Terlalu banyak berarti terbuang, terlalu sedikit berarti pembeli
pulang kosong, dan pesanan Snack Box bisa terlupa. NiagaPilot mencatat order, jumlah jadi, sisa, dan
pesanan di satu aplikasi, lalu _agent_ menggabungkannya menjadi usulan jumlah per varian. Rencana
baru berlaku setelah pemilik mengoreksi dan menyetujuinya (_human-in-the-loop_).

Dibuat untuk **Tech League 2026, cabang Software Development** (GDG on Campus IPB).
Masalahnya diangkat dari usaha arem-arem nyata di Bontang, Kalimantan Timur. **Semua data di repositori
dan demo ini sintetis.**

**Ingin langsung mencoba? Ikuti [PETUNJUK.md](PETUNJUK.md).**

---

## 1. Fitur utama

1. **_Agent_ rencana produksi.** Pemilik menulis dengan kalimat biasa, misalnya _"Modal besok maksimal
   Rp400.000, jangan buat Bukhari"_. _Agent_ membaca penjualan, pesanan, dan sisa lewat _tool_,
   menyusun draf, lalu berhenti menunggu keputusan. Setiap langkahnya terlihat.
2. **Persetujuan pemilik.** Angka bisa diubah langsung di kartu persetujuan, atau ditolak dengan alasan
   agar _agent_ menyusun ulang. Usulan yang tidak diputuskan akan kedaluwarsa, tidak pernah disetujui otomatis.
3. **Kasir.** Tombol produk, tunai/QRIS/transfer, kembalian, pembatalan dengan alasan, dan pengaman
   agar order tidak tersimpan dobel saat jaringan putus.
4. **Pesanan Snack Box.** Isi dicatat per varian karena mengikuti budget pemesan, lengkap dengan uang muka.
   Pesanan aktif otomatis masuk perhitungan rencana.
5. **Jumlah jadi dan tutup hari.** Karyawan mencatat yang dibuat, yang masih layak jual, dan yang dibuang.
   Selisih dengan catatan ditampilkan, tidak disembunyikan.

Pendukung: ringkasan, laporan PDF/CSV, log aktivitas, serta peran _Owner_ dan _Staff_ yang ditegakkan di _backend_.

### Cara angka dihitung

```
saran = pesanan + max(0, perkiraan eceran - sisa layak jual)
```

Perkiraan eceran adalah rata-rata penjualan biasa pada maksimal 6 hari buka terakhir. Hari saat produk
habis diperlakukan sebagai batas bawah permintaan, dan pesanan khusus tidak masuk rata-rata. Hitungan ada
di [`planner.ts`](backend/api/src/lib/planner.ts) dan diuji dengan `node:test`. **LLM tidak menghitung**: ia
menerjemahkan kalimat pemilik menjadi batasan yang divalidasi server. Ini rata-rata sederhana, bukan klaim
prediksi yang akurat.

### Fitur yang disembunyikan

Pelanggan, peta, _supplier_, PO, promo, dan klasifikasi ML dari versi awal masih ada di kode, tetapi dimatikan
agar produk fokus. Nyalakan dengan `LEGACY_FEATURES=true` (API dan AI) dan `VITE_LEGACY_FEATURES=true`. Data demo tidak mengisi fitur ini.

## 2. _Tech stack_

| Lapisan                      | Teknologi (versi)                                                                                                                                   |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| _Frontend_ (`frontend/`)     | React 19.3, Vite 8.4, TypeScript 6, Tailwind CSS 4, React Router 8.5, Recharts 3.11, Leaflet 1.9, lucide-react, supabase-js 2.120 (Auth & Realtime) |
| API (`backend/api/`)         | Node.js 22.22+, Express 5.3, zod 4.6, helmet 9, PDFKit 0.21, supabase-js 2.120                                                                      |
| _AI service_ (`backend/ai/`) | Python 3.12+, FastAPI, Pydantic 2, httpx, scikit-learn 1.10.0 (RandomForest), NumPy                                                                 |
| LLM                          | Google Gemini `gemini-3.6-flash` lewat _function calling_ (REST), cadangan `gemini-3.5-flash-lite`                                                  |
| Database (`supabase/`)       | Supabase: PostgreSQL + _Row Level Security_, Auth, Realtime, Storage                                                                                |
| Kualitas kode                | ESLint, Prettier, Ruff, pytest, `node:test` (lewat tsx)                                                                                             |

Daftar lengkap dependensi beserta lisensinya ada di [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md).

### Arsitektur

```
 Browser (React)
   │  REST + JWT                       Supabase Auth & Realtime (hanya baca, RLS per usaha)
   ▼                                              ▲
 Express API ──── satu-satunya penulis data ──► Supabase Postgres / Storage
   │  ▲ /internal/* (X-Internal-Token)            ▲
   ▼  │                                           │ log agent_runs / agent_steps
 FastAPI: agent loop (PLAN → EXECUTE → ADAPT → GATE → RESUME)
   │
   ▼
 Gemini (function calling), atau mode simulasi tanpa AI
```

_Frontend_ dan _backend_ adalah aplikasi terpisah (_decoupled_) yang hanya berkomunikasi lewat REST.
LLM tidak pernah menulis SQL: setiap _tool_ divalidasi dengan Pydantic lalu dijalankan oleh endpoint
Express yang query-nya terparameter dan dibatasi `business_id`. Batas per _run_: 10 _tool call_,
20 detik per _tool_, 2 menit per _run_.

## 3. Prasyarat sistem

- **Node.js ≥ 22.22** dan **Python ≥ 3.12**
- Proyek **Supabase** yang baru dan kosong (paket gratis cukup)
- **API key Gemini** dari [Google AI Studio](https://aistudio.google.com/apikey). Tanpa ini aplikasi tetap
  berjalan dalam mode simulasi yang diberi label jelas dan bukan AI.

## 4. _Environment variables_

`node scripts/siapkan.mjs` menulis ketiga berkas `.env`. Penjelasan tiap variabel ada di `.env.example` masing-masing
aplikasi. **Jangan pernah meng-_commit_ `.env`.**

| Berkas             | Rahasia                                                      | Lainnya                                                                                                        |
| ------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `backend/api/.env` | `SUPABASE_SERVICE_ROLE_KEY`, `INTERNAL_TOKEN`                | `SUPABASE_URL`, `CORS_ORIGIN`, `AI_SERVICE_URL`, `AGENT_RUNS_PER_HOUR`, `DEMO_PASSWORD`, `LEGACY_FEATURES`     |
| `backend/ai/.env`  | `LLM_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `INTERNAL_TOKEN` | `LLM_PROVIDER` (`gemini`/`simulasi`), `LLM_MODEL`, `LLM_FALLBACK_MODEL`, `API_INTERNAL_URL`, `LEGACY_FEATURES` |
| `frontend/.env`    | tidak ada, semua nilainya terlihat di browser                | `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DEMO_PASSWORD`, `VITE_LEGACY_FEATURES`    |

## 5. Cara menjalankan (_getting started_)

```bash
node scripts/siapkan.mjs      # sekali: menulis .env dan memasang dependensi
#  lalu jalankan supabase/semua-migrasi.sql di SQL Editor Supabase (sekali)
node scripts/isi-demo.mjs     # mengisi data contoh
node scripts/jalankan.mjs     # buka http://localhost:5173
```

Penjelasan langkah demi langkah ada di [PETUNJUK.md](PETUNJUK.md). Cara memasangnya di internet (Supabase, Render,
Vercel) ada di [docs/DEPLOY.md](docs/DEPLOY.md).

Pemeriksaan kualitas:

```bash
cd frontend    && npx pnpm@10 typecheck && npx pnpm@10 lint && npx pnpm@10 build
cd backend/api && npx pnpm@10 typecheck && npx pnpm@10 lint && npx pnpm@10 test
cd backend/ai  && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/ruff check . && .venv/bin/pytest
node scripts/uji-harian.mjs   # satu hari penuh lewat API, hanya untuk Supabase lokal
```

## 6. Contoh penggunaan

1. Karyawan mencatat order di **Kasir**, pesanan Snack Box di **Pesanan**, lalu menutup hari di **Produksi**.
2. Pemilik membuka **Agent** dan menulis _"Siapkan rencana produksi untuk hari produksi berikutnya."_
3. _Agent_ membaca data, menyusun draf, dan berhenti dengan status **Menunggu persetujuan**.
4. Pemilik mengubah jumlah lalu menyetujui, atau menolak dengan alasan _"maksimal 120 buah"_ agar disusun ulang.
5. Rencana yang disetujui tampil di halaman **Produksi** karyawan. Semua keputusan tercatat di **Log Aktivitas**.

## 7. Kredensial demo

| Peran   | Email                                             | Bisa                                                           |
| ------- | ------------------------------------------------- | -------------------------------------------------------------- |
| _Owner_ | `pemilik.demo@example.com`                        | Semua fitur, termasuk memberi instruksi dan menyetujui rencana |
| _Staff_ | `dimas.demo@example.com`, `rani.demo@example.com` | Kasir, pesanan, jumlah jadi, tutup hari                        |

Kata sandi dibuat acak oleh `siapkan.mjs` dan tersimpan sebagai `DEMO_PASSWORD`. **Sebelum mengumpulkan karya,
tuliskan kata sandi _deployment_ demo di sini** supaya juri bisa masuk. Halaman masuk juga punya tombol satu klik.

### Data demo

Seluruh data dibangkitkan [`supabase/seed/generate.py`](supabase/seed/generate.py): 60 hari penjualan, produksi,
sisa, dan pesanan untuk usaha fiktif "Warung Arem Bu Sari". Tidak ada transaksi, pelanggan, atau harga modal asli.

## 8. Lisensi & _acknowledgments_

- **Kode** dirilis dengan lisensi [MIT](LICENSE).
- **Data demo** sintetis dan ikut lisensi yang sama.
- Peta: © kontributor [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL).
- Font: Plus Jakarta Sans (SIL OFL 1.1). Ikon: Lucide (ISC).
- Semua _library_ pihak ketiga dan lisensinya tercantum di
  [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md).
- Referensi pola UX _agentic_ (rencana yang terlihat, gerbang persetujuan, saran proaktif):
  - Smashing Magazine, _Designing Agentic AI: Practical UX Patterns_ (2026)
  - Shopify Help Center, _Sidekick Pulse_

**Deklarasi penggunaan _AI tools_.** Pengembangan dibantu **Claude Code (Anthropic)** untuk
penulisan dan peninjauan kode, pengujian, dan dokumentasi. Seluruh keputusan produk, desain, dan
arsitektur ditinjau dan disetujui oleh tim. Di dalam aplikasi, _agent_ memakai **Google Gemini**
sebagai LLM.
