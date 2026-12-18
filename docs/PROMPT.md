# Prompt Kickoff untuk Coding Agent

Salin prompt di bawah ke coding agent kamu (Claude Code, Cursor, Codex, dll.) setelah file berikut ada di repo:

- `AGENT.md` (root)
- `docs/PRD.md`
- `docs/DESIGN.md`
- `docs/guidebook.pdf` (guidebook lomba)

---

## Prompt utama

```
Kamu akan membangun aplikasi web NiagaPilot untuk lomba Tech League 2026 cabang Software Development.

Sebelum menulis kode apa pun, baca berurutan:
1. AGENT.md         — aturan kerja, arsitektur, skema DB, daftar tool agent
2. docs/PRD.md      — kebutuhan produk dan scope MVP
3. docs/DESIGN.md   — design system dan pola UI
4. docs/guidebook.pdf — aturan lomba (otoritas tertinggi)

Prioritas jika bertentangan: guidebook > PRD > AGENT.md > DESIGN.md.

Tech stack (jangan diganti):
- Frontend: React + Vite + Tailwind CSS, Recharts, React-Leaflet
- Backend: Node.js + Express
- Database: PostgreSQL di Supabase (Auth, Storage, Realtime, RLS)
- AI: Python + FastAPI, model klasifikasi scikit-learn, LLM dengan function calling sebagai otak agent
- Deployment: Vercel (frontend) + Supabase; FastAPI di layanan non-serverless

Inti produk yang WAJIB terpenuhi (4 kriteria lomba):
1. Bukan chatbot teks: setiap run agent menghasilkan aksi/artefak nyata.
2. Tool calling: query DB, model klasifikasi, buat file laporan, buat draf PO/promo, webhook supplier.
3. Reasoning & task decomposition: agent membuat rencana, mengeksekusi per langkah, adaptif, dan replan setelah ditolak.
4. Human-in-the-loop: aksi kritis hanya menjadi pending_action dan dieksekusi oleh Express setelah owner menyetujui. Ditegakkan di backend.

Langkah pertama:
- Ringkas pemahamanmu tentang produk dalam maks. 10 poin.
- Tulis rencana implementasi per fase sesuai daftar fase di bawah.
- Sebutkan pertanyaan atau ambiguitas yang perlu aku jawab.
Jangan mulai coding sebelum aku setuju dengan rencananya.

Fase:
F1. Setup monorepo (frontend/, backend/api, backend/ai, supabase/), .env.example, lint/format.
F2. Migrasi skema DB + RLS + Realtime, script seed data sintetis (Faker id_ID) termasuk skenario demo.
F3. Auth Supabase + role owner/staff + akun demo; layout, sidebar, routing sesuai DESIGN.md.
F4. CRUD produk/stok/penjualan/pelanggan/supplier di Express + halaman frontend.
F5. Endpoint analytics + Dashboard (Recharts) + peta pelanggan (Leaflet).
F6. FastAPI: training & endpoint model klasifikasi + laporan metrik.
F7. FastAPI: agent loop (plan → execute → adapt → gate → resume) + tool registry + logging ke agent_steps.
F8. Agent Workspace (timeline real-time) + Approval Center + eksekusi aksi kritis di Express + audit log.
F9. Laporan PDF/CSV ke Supabase Storage + halaman Laporan & Log Aktivitas.
F10. Error handling, polish UI, deploy, README lengkap sesuai guidebook, docs/DEPENDENCIES.md.

Di akhir setiap fase:
- jalankan dan uji fitur fase itu,
- tampilkan ringkasan apa yang selesai, cara mengujinya, dan apa yang belum,
- commit dengan pesan Conventional Commits,
- tunggu konfirmasiku sebelum lanjut ke fase berikutnya.

Aturan penting:
- LLM agent tidak boleh menulis SQL; semua tool berupa fungsi dengan parameter tervalidasi.
- Jangan pernah melemahkan pemeriksaan role/approval untuk mempermudah.
- Semua data pribadi sintetis. Jangan commit secret.
- Semua teks UI berbahasa Indonesia baku.
- Tulis kode yang bisa kami jelaskan saat sesi tanya jawab final: sederhana, terstruktur, diberi komentar secukupnya.
```

---

## Prompt lanjutan (pakai saat dibutuhkan)

**Lanjut fase:**

```
Fase sebelumnya oke. Lanjut ke F{n}. Ingat cek ulang AGENT.md bagian yang relevan sebelum mulai.
```

**Uji skenario demo end-to-end:**

```
Jalankan skenario demo dari AGENT.md §11 (Definition of Done) satu per satu dan laporkan mana yang lolos/gagal beserta penyebabnya. Perbaiki yang gagal.
```

**Audit kesesuaian guidebook:**

```
Baca ulang docs/guidebook.pdf. Buat checklist semua deliverable dan aturan teknis, lalu tandai mana yang sudah terpenuhi oleh repo ini dan mana yang belum.
```

**Persiapan video demo:**

```
Susun skrip video demo 2,5 menit (1 take) yang menampilkan: login demo, dashboard, instruksi ke agent, rencana dan tool call real-time, kartu approval, reject dengan alasan lalu replan, approve lalu webhook terkirim, dan laporan final. Cantumkan apa yang harus diklik di tiap detik.
```
