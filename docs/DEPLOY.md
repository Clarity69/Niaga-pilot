# Memasang NiagaPilot di internet

Tiga bagian dipasang terpisah: database di Supabase, API dan layanan _agent_ di Render, tampilan di Vercel.
Berkas konfigurasinya sudah ada (`render.yaml`, `frontend/vercel.json`), tetapi **pemasangannya belum pernah
dicoba**. Sisihkan waktu untuk memperbaiki hal kecil, jangan memulainya di hari terakhir.

## 1. Database

1. Buat proyek Supabase **baru**. Jalankan `supabase/semua-migrasi.sql` sekali di SQL Editor.
2. Di laptop, isi `.env` dengan `node scripts/siapkan.mjs`, lalu isi data contoh dengan `node scripts/isi-demo.mjs --ya`.

Jangan memakai proyek yang berisi data asli. Kata sandi akun contoh akan diketahui umum.

## 2. API dan layanan agent (Render)

1. Render > **New** > **Blueprint** > pilih repository ini. Render membaca `render.yaml`.
2. Isi nilai yang diminta:

| Layanan          | Variabel                                    | Nilai                                                        |
| ---------------- | ------------------------------------------- | ------------------------------------------------------------ |
| `niagapilot-api` | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | dari Supabase > Settings > API Keys (_secret key_)           |
| `niagapilot-api` | `AI_SERVICE_URL`                            | alamat `https://` layanan `niagapilot-ai`                    |
| `niagapilot-api` | `CORS_ORIGIN`                               | alamat Vercel, tanpa garis miring di akhir                   |
| `niagapilot-ai`  | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | sama dengan API                                              |
| `niagapilot-ai`  | `API_INTERNAL_URL`                          | alamat `https://` layanan `niagapilot-api`                   |
| `niagapilot-ai`  | `LLM_API_KEY`                               | kunci Gemini dari [Google AI Studio](https://aistudio.google.com/apikey) |

Alamat layanan baru diketahui setelah layanan dibuat. Isi sementara dengan `https://contoh.onrender.com`, lalu
perbaiki dan _deploy_ ulang. `INTERNAL_TOKEN` dibuat dan disamakan otomatis.

Periksa: `/health` di kedua alamat harus menjawab `"status":"ok"`, dan di layanan agent `"mode":"gemini"`.

## 3. Tampilan (Vercel)

1. **Add New Project** > pilih repository ini > **Root Directory**: `frontend`.
2. Isi `VITE_API_URL` (alamat `niagapilot-api`), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (_publishable key_,
   bukan _secret key_), dan `VITE_DEMO_PASSWORD` bila ingin tombol masuk satu klik untuk juri.
3. Salin alamat Vercel ke `CORS_ORIGIN` di `niagapilot-api`.

Semua nilai `VITE_*` bisa dibaca siapa saja lewat browser.

## 4. Supaya tetap hidup selama penjurian

- Layanan gratis Render tertidur setelah 15 menit tidak dipakai dan butuh sekitar satu menit untuk bangun.
  Buka `/health` kedua layanan beberapa menit sebelum presentasi atau perekaman video.
- Jatah gratisnya 750 jam per bulan **untuk semua layanan**. Dua layanan yang dipaksa hidup 24 jam menghabiskannya
  dalam sekitar 15 hari, lalu keduanya dihentikan sampai bulan berikutnya. Jadi jangan memasang _pinger_ 24 jam
  untuk keduanya; biarkan tertidur atau pakai paket berbayar selama penjurian.
- Proyek gratis Supabase dijeda bila lama tidak dipakai. Buka aplikasinya setidaknya beberapa hari sekali.

Sumber batas Render: <https://render.com/docs/free>.

## 5. Periksa sebelum dikumpulkan

- [ ] Masuk sebagai pemilik dan karyawan dari HP dengan jaringan seluler.
- [ ] Halaman Agent tidak menampilkan "Mode simulasi".
- [ ] Satu alur penuh: tutup hari, minta rencana, tolak dengan alasan, rencana baru, setujui.
- [ ] Memuat ulang halaman `/produksi` tidak menghasilkan 404.
- [ ] Kata sandi demo sudah ditulis di README, dan tidak ada `.env` di repository.
- [ ] Versi yang terpasang sama dengan kode di repository dan video.
