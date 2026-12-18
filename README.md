# NiagaPilot

Aplikasi web manajemen UMKM dengan **AI agent operasional** dan gerbang persetujuan manusia (_human-in-the-loop_).
Tech League 2026 — cabang Software Development.

> README lengkap (fitur, _tech stack_, prasyarat, _environment variables_, cara menjalankan, contoh penggunaan,
> kredensial demo, lisensi) disusun pada fase F10.

## Struktur (decoupled)

Frontend dan backend adalah aplikasi terpisah: masing-masing punya `package.json`/dependensi, `.env`,
dan deployment sendiri. Keduanya hanya berkomunikasi lewat REST API.

| Folder      | Isi                     | Jalankan (dev)                                                                                                                                |
| ----------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`  | React + Vite + Tailwind | `cd apps/web && pnpm install && pnpm dev` → :5173                                                                                             |
| `apps/api`  | Express (TypeScript)    | `cd apps/api && pnpm install && pnpm dev` → :4000                                                                                             |
| `apps/ai`   | FastAPI (agent + model) | `cd apps/ai && python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/uvicorn app.main:app --reload --port 8000` |
| `supabase/` | Migrasi & seed          | (F2)                                                                                                                                          |

Salin `.env.example` menjadi `.env` di tiap app sebelum menjalankan.
