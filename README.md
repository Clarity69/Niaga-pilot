# NiagaPilot

**Asisten operasional UMKM berbasis _AI agent_: _agent_ yang mengerjakan, pemilik usaha yang memutuskan.**

NiagaPilot adalah aplikasi web manajemen usaha kecil (produk, stok, penjualan, pelanggan, _supplier_)
dengan **_AI agent_ operasional**. Pemilik cukup memberi instruksi biasa, misalnya _"Kenapa penjualan
minggu ini turun, dan apa yang harus aku lakukan?"_. _Agent_ lalu menyusun rencana, memakai data usaha
lewat _tool_, menyiapkan draf PO, promo, atau laporan, dan **berhenti meminta persetujuan** sebelum
aksi penting dijalankan (_human-in-the-loop_).

Dibuat untuk **Tech League 2026, cabang Software Development** (GDG on Campus IPB).
Studi kasus: **Hugo Rumah Arem Arem**, Bontang, Kalimantan Timur. Datanya asli dan dipakai dengan izin
pemilik usaha (lihat [Data demo](#data-demo)).

---

## 1. Fitur utama

**_AI agent_ (bukan _chatbot_)**

- **Rencana yang terlihat.** Instruksi dipecah menjadi langkah-langkah yang tampil di panel _Rencana_.
  Jika hasil _tool_ mengubah situasi, rencana direvisi dan ditandai "Rencana diperbarui".
- **_Tool calling_ nyata.** _Agent_ memakai 14 _tool_ bertipe (ringkasan penjualan, produk terlaris,
  stok, _supplier_, klasifikasi ML, draf PO, draf promo, laporan PDF, kirim PO, dan lain-lain).
  Setiap pemanggilan tercatat di _Log tool_ beserta input, output, dan durasinya, dan diperbarui
  secara _real-time_.
- **Gerbang persetujuan.** Aksi kritis (kirim PO ke _supplier_ lewat _webhook_, terapkan promo,
  ubah harga, koreksi stok) hanya membuat permintaan persetujuan. Pemilik dapat menyetujui atau
  menolak dengan alasan, misalnya "Budget maksimal Rp500.000". Jika ditolak, _agent_ menyusun ulang
  rencananya.
- **Hasil nyata.** Hasil kerja _agent_ berupa baris PO, promo, dan berkas laporan, bukan sekadar teks.
- **Bilah kemajuan.** Menampilkan langkah ke-berapa dari total, waktu berjalan, dan aktivitas saat ini.
- **Batas pemakaian.** Instruksi dibatasi per jam (default 12) untuk melindungi kuota LLM pada akun
  demo publik.

**Manajemen usaha**

- **Dashboard.**
  - Kartu _Perlu perhatian_ merangkum masalah terpenting dan menawarkan satu klik ke _agent_.
  - 4 KPI dibandingkan dengan minggu sebelumnya.
  - Tren omzet, produk terlaris, porsi kategori, dan perkiraan kapan stok habis.
- **Produk & stok.** Mutasi stok dan badge klasifikasi ML: _laris_, _stabil_, _lambat_,
  _berisiko habis_. Bahan baku (mis. es batu) dipantau stok dan pemakaiannya serta bisa dipesan
  lewat PO, tetapi tidak bisa dijual atau dipromosikan.
- **Penjualan.** Pencatatan cepat yang otomatis mengurangi stok, dengan filter tanggal dan saluran.
- **Pelanggan.** Peta sebaran pelanggan (Leaflet + OpenStreetMap).
- **_Supplier_ & PO.**
- **Laporan PDF & CSV.** Dibuat oleh pengguna atau oleh _agent_, lalu diunduh lewat _signed URL_.
- **Log aktivitas.** Merekam semua aksi _agent_ dan keputusan pengguna (_audit log_).
- **Peran _Owner_ dan _Staff_.** _Staff_ dapat mencatat penjualan dan stok tetapi tidak dapat
  memberi instruksi atau menyetujui aksi. Aturan ini ditegakkan di _backend_ (HTTP 403).

## 2. _Tech stack_

| Lapisan                      | Teknologi (versi)                                                                                                                                   |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| _Frontend_ (`frontend/`)     | React 19.3, Vite 8.4, TypeScript 6, Tailwind CSS 4, React Router 8.5, Recharts 3.11, Leaflet 1.9, lucide-react, supabase-js 2.120 (Auth & Realtime) |
| API (`backend/api/`)         | Node.js 24+, Express 5.3, zod 4.6, helmet 9, PDFKit 0.21, supabase-js 2.120                                                                         |
| _AI service_ (`backend/ai/`) | Python 3.12+, FastAPI, Pydantic 2, httpx, scikit-learn 1.10.0 (RandomForest), NumPy                                                                 |
| LLM                          | Google Gemini `gemini-2.5-flash` lewat _function calling_ (REST), cadangan `gemini-2.5-flash-lite`                                                  |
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
 FastAPI: agent loop (PLAN → EXECUTE → ADAPT → GATE → RESUME) + model klasifikasi
   │
   ▼
 Gemini (function calling)          Webhook supplier (PO yang disetujui)
```

_Frontend_ dan _backend_ adalah aplikasi terpisah (_decoupled_) yang hanya berkomunikasi lewat REST.
LLM tidak pernah menulis SQL: setiap _tool_ divalidasi dengan Pydantic lalu dijalankan oleh endpoint
Express yang query-nya terparameter dan dibatasi `business_id`. Batas per _run_: 10 _tool call_,
20 detik per _tool_, 2 menit per _run_.

## 3. Prasyarat sistem

- **Node.js ≥ 24** (diuji pada 26) dan **pnpm ≥ 10** (diuji pada 12)
- **Python ≥ 3.12** (diuji pada 3.14)
- Proyek **Supabase** (paket gratis cukup)
- **API key Gemini** dari [Google AI Studio](https://aistudio.google.com/apikey)
- Opsional: URL penerima _webhook_ untuk melihat PO terkirim, misalnya [webhook.site](https://webhook.site)

## 4. _Environment variables_

Salin `.env.example` menjadi `.env` di setiap aplikasi. **Jangan pernah meng-_commit_ `.env`.**

**`frontend/.env`**

| Variabel                                             | Keterangan                                                                         |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `VITE_API_URL`                                       | URL Express API, mis. `http://localhost:4000`                                      |
| `VITE_SUPABASE_URL`                                  | URL proyek Supabase                                                                |
| `VITE_SUPABASE_ANON_KEY`                             | Kunci **publik** Supabase (`sb_publishable_…`), hanya untuk Auth & Realtime        |
| `VITE_DEMO_OWNER_EMAIL` / `VITE_DEMO_OWNER_PASSWORD` | Akun demo untuk tombol satu klik di halaman masuk (kosongkan untuk menyembunyikan) |
| `VITE_DEMO_STAFF_EMAIL` / `VITE_DEMO_STAFF_PASSWORD` | Sama, untuk peran _Staff_                                                          |

**`backend/api/.env`**

| Variabel                    | Keterangan                                                          |
| --------------------------- | ------------------------------------------------------------------- |
| `PORT`                      | Port API (default `4000`)                                           |
| `CORS_ORIGIN`               | _Origin_ _frontend_ yang diizinkan, dipisah koma                    |
| `SUPABASE_URL`              | URL proyek Supabase                                                 |
| `SUPABASE_SERVICE_ROLE_KEY` | **Rahasia.** _Secret key_ Supabase (`sb_secret_…`), hanya di server |
| `AI_SERVICE_URL`            | URL FastAPI (default `http://localhost:8000`)                       |
| `INTERNAL_TOKEN`            | **Rahasia.** Token bersama Express ↔ FastAPI (≥ 16 karakter)        |
| `SUPPLIER_WEBHOOK_DEFAULT`  | Penerima PO jika _supplier_ tidak punya _webhook_ sendiri           |
| `AGENT_RUNS_PER_HOUR`       | Batas instruksi _agent_ per usaha per jam (default `12`)            |

**`backend/ai/.env`**

| Variabel                    | Keterangan                                                              |
| --------------------------- | ----------------------------------------------------------------------- |
| `LLM_API_KEY`               | **Rahasia.** API key Gemini                                             |
| `LLM_MODEL`                 | Model utama (default `gemini-2.5-flash`)                                |
| `LLM_FALLBACK_MODEL`        | Model cadangan saat model utama sibuk (default `gemini-2.5-flash-lite`) |
| `LLM_THINKING_BUDGET`       | Opsional; `0` = _thinking_ nonaktif (paling cepat)                      |
| `SUPABASE_URL`              | URL proyek Supabase                                                     |
| `SUPABASE_SERVICE_ROLE_KEY` | **Rahasia.** Hanya untuk mencatat `agent_runs` / `agent_steps`          |
| `API_INTERNAL_URL`          | URL Express untuk `/internal/*` (default `http://localhost:4000`)       |
| `INTERNAL_TOKEN`            | Harus sama dengan milik Express                                         |

## 5. Cara menjalankan (_getting started_)

```bash
git clone https://github.com/Clarity69/Niaga-pilot.git niagapilot && cd niagapilot

# 1) Database: terapkan migrasi supabase/migrations ke proyek Supabase Anda
#    (Supabase CLI atau SQL editor). Isi backend/api/.env dulu: seed membaca
#    SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY dari sana. Detail: supabase/README.md
cd supabase/seed && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python generate.py          # reset + isi data demo, juga membuat akun demo
cd ../..

# 2) Express API → http://localhost:4000
cd backend/api && cp .env.example .env   # isi nilainya
pnpm install && pnpm dev

# 3) AI service → http://localhost:8000 (terminal baru)
cd backend/ai && cp .env.example .env    # isi nilainya
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --port 8000

# 4) Frontend → http://localhost:5173 (terminal baru)
cd frontend && cp .env.example .env      # isi nilainya
pnpm install && pnpm dev
```

Pemeriksaan kualitas:

```bash
cd frontend    && pnpm typecheck && pnpm lint && pnpm build
cd backend/api && pnpm typecheck && pnpm lint && pnpm test
cd backend/ai  && .venv/bin/ruff check . && .venv/bin/pytest
```

Model klasifikasi sudah tersimpan di `backend/ai/models/`. Untuk melatih ulang, jalankan
`cd backend/ai && .venv/bin/python -m app.ml.train`. Metrik lengkapnya ada di
[`backend/ai/ML_REPORT.md`](backend/ai/ML_REPORT.md).

## 6. Contoh penggunaan

**Skenario inti: penjualan turun karena produk andalan habis.**

1. Masuk sebagai **Demo _Owner_**. Dashboard menampilkan kartu _Perlu perhatian_: omzet 7 hari
   turun, dan 2 arem-arem terlaris habis.
2. Klik **Minta _agent_ menangani**. Halaman _Agent_ terbuka dengan instruksi sudah terisi, lalu
   klik **Jalankan _agent_**.
3. Amati panel kanan.
   - _Rencana_ disusun.
   - _Log tool_ terisi secara _real-time_: `get_sales_summary`, `get_top_products`,
     `get_stock_levels`, `create_draft_po`, lalu `request_send_po`.
   - _Agent_ berhenti dengan status **Menunggu persetujuan**.
4. Kartu persetujuan menampilkan isi PO, total, alasan _agent_ (lengkap dengan angka), dan dampaknya.
5. Pilih salah satu:
   - **Tolak & beri alasan**, misalnya "Budget maksimal Rp500.000". _Agent_ akan menyusun ulang
     rencana dan mengajukan PO yang lebih kecil.
   - **Setujui & kirim**. Express mengirim PO ke _webhook_ _supplier_, lalu _agent_ melanjutkan
     dan menulis ringkasan akhir.
6. Buka **Log Aktivitas** untuk jejak lengkap, dan **Laporan** untuk membuat atau mengunduh PDF/CSV
   (atau minta _agent_: "Buatkan laporan penjualan mingguan.").
7. Masuk sebagai **Demo _Staff_**. Tombol instruksi dan persetujuan terkunci, dan API menolak
   dengan HTTP 403.

## 7. Kredensial demo

| Peran   | Email                    | Kata sandi       | Bisa                                                        |
| ------- | ------------------------ | ---------------- | ----------------------------------------------------------- |
| _Owner_ | `demo.owner@example.com` | `DemoOwner2026!` | Semua fitur, termasuk memberi instruksi dan menyetujui aksi |
| _Staff_ | `demo.staff@example.com` | `DemoStaff2026!` | Mencatat penjualan & stok, melihat dashboard dan laporan    |

Halaman masuk juga menyediakan tombol **satu klik** untuk kedua akun. Akun demo hanya berisi data
usaha demo. Menjalankan `generate.py` ulang akan mengembalikan data ke kondisi awal skenario.

### Data demo

| Sumber                                | Isi                                                                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Asli** (kasir Hugo Rumah Arem Arem) | Nama usaha, 27 produk beserta harga dan kategori, 186 transaksi sejak 1 Des 2026 (backup 19 Des). Dipakai **dengan izin pemilik** |
| **Dilengkapi**                        | Harga pokok yang kosong, satuan, SKU, dan perbaikan ejaan nama produk                                             |
| **Sintetis**                          | Riwayat 90 hari yang dibangkitkan dari pola keranjang dan jam ramai asli, serta skenario stok habis               |
| **Fiktif**                            | Semua data pribadi: pelanggan, kontak _supplier_, dan akun demo (Faker `id_ID`)                                   |

Data pribadi dari cadangan kasir (nama pemilik, telepon, alamat, PIN, dan sebagainya) **tidak
diambil**. Rinciannya ada di [`supabase/README.md`](supabase/README.md). Metrik model klasifikasi
dihitung pada data latih sintetis dan dilaporkan apa adanya di `ML_REPORT.md`.

## 8. Lisensi & _acknowledgments_

- **Kode** dirilis dengan lisensi [MIT](LICENSE).
- **Data usaha** Hugo Rumah Arem Arem (`supabase/seed/data/hugo_pos.json`) **tidak** termasuk
  lisensi MIT. Data ini dipakai dengan izin pemilik khusus untuk demo kompetisi.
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
