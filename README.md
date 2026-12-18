# NiagaPilot

Aplikasi web manajemen UMKM dengan **AI agent operasional** dan gerbang persetujuan manusia (_human-in-the-loop_).
Tech League 2026 — cabang Software Development.

> README lengkap (fitur, _tech stack_, prasyarat, _environment variables_, cara menjalankan, contoh penggunaan,
> kredensial demo, lisensi) disusun pada fase F10.

## Struktur (decoupled)

Frontend dan backend adalah aplikasi terpisah: masing-masing punya `package.json`/dependensi, `.env`,
dan deployment sendiri. Keduanya hanya berkomunikasi lewat REST API.

| Folder        | Isi                     | Jalankan (dev)                                                                                                                                   |
| ------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `frontend/`   | React + Vite + Tailwind | `cd frontend && pnpm install && pnpm dev` → :5173                                                                                                |
| `backend/api` | Express (TypeScript)    | `cd backend/api && pnpm install && pnpm dev` → :4000                                                                                             |
| `backend/ai`  | FastAPI (agent + model) | `cd backend/ai && python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/uvicorn app.main:app --reload --port 8000` |
| `supabase/`   | Migrasi & seed          | lihat `supabase/README.md`                                                                                                                       |

Salin `.env.example` menjadi `.env` di tiap app sebelum menjalankan.

Model klasifikasi produk sudah tersimpan di `backend/ai/models/`. Untuk melatih ulang:
`cd backend/ai && .venv/bin/python -m app.ml.train` (metrik lengkap di `backend/ai/ML_REPORT.md`).
