# AGENT.md — Instruksi untuk Coding Agent

> **Pembaruan lingkup (1 Jan 2027).** Fokus produk sekarang: satu aplikasi kasir dengan _agent_ yang
> menyusun **rencana produksi harian**. Alur, aturan hitung, dan tabel baru dijelaskan di `README.md` dan
> `supabase/README.md`. Pelanggan, peta, _supplier_, PO, promo, dan klasifikasi ML disembunyikan
> (`LEGACY_FEATURES`), jadi bagian di bawah yang membahasnya adalah catatan rancangan awal. Data demo
> sepenuhnya sintetis. Aturan keamanan di bagian 3, 5, dan 9 tetap berlaku.

File ini adalah aturan kerja untuk AI coding agent yang membangun **NiagaPilot**.
Baca seluruh file ini sebelum menulis kode. Lalu baca:

1. `docs/PRD.md`: apa yang dibangun dan kenapa
2. `docs/DESIGN.md`: tampilan dan pola UI
3. `docs/guidebook.pdf`: aturan lomba (**otoritas tertinggi**)

Urutan prioritas jika bertentangan: **guidebook > PRD > AGENT.md > DESIGN.md > asumsi sendiri**.
Jika ada yang ambigu dan berdampak besar, tanya dulu. Jangan menebak.

---

## 1. Tech stack (jangan diganti tanpa izin)

| Lapisan     | Teknologi                                                                                                                                                              |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend    | React + Vite + Tailwind CSS, React Router, Recharts, React-Leaflet, `@supabase/supabase-js`                                                                            |
| Backend     | Node.js + Express (TypeScript disarankan), zod untuk validasi                                                                                                          |
| Database    | PostgreSQL di Supabase (Auth, Storage, Realtime, RLS)                                                                                                                  |
| AI service  | Python + FastAPI, scikit-learn (model klasifikasi), LLM dengan function calling (default: Gemini API; nama model diatur lewat env `LLM_MODEL`)                         |
| Visualisasi | Recharts (grafik), Leaflet (peta, tile OpenStreetMap dengan atribusi)                                                                                                  |
| Deployment  | Frontend → Vercel. Express → Vercel (serverless) atau Render. FastAPI → Render/Railway/Cloud Run (agent loop berjalan lama, hindari timeout serverless). DB → Supabase |

> Model klasifikasi saja **tidak** membuat sistem menjadi agent. LLM berperan sebagai otak perencana yang memanggil tool; model klasifikasi adalah salah satu tool-nya.

## 2. Struktur repo (monorepo)

```
niagapilot/
├── AGENT.md
├── README.md
├── docs/
│   ├── PRD.md
│   ├── DESIGN.md
│   └── guidebook.pdf
├── frontend/         # React + Vite + Tailwind
├── backend/
│   ├── api/          # Express
│   └── ai/           # FastAPI (agent + model)
│       ├── app/
│       │   ├── agent/      # loop, planner, tool registry
│       │   ├── tools/      # implementasi tool
│       │   ├── ml/         # training + inference klasifikasi
│       │   └── main.py
│       └── models/         # artefak model .joblib (kecil)
├── supabase/
│   ├── migrations/
│   └── seed/          # script generate data sintetis
└── .env.example       # per app juga punya .env.example
```

**Decoupled (keputusan tim, 18 Des 2026):** Folder `frontend/` dan `backend/` dipisah; `frontend/`, `backend/api`, dan `backend/ai` adalah aplikasi yang berdiri sendiri. Masing-masing punya dependensi/lockfile, `.env`, dan deployment sendiri, tanpa workspace bersama dan tanpa kode yang dibagi. Frontend hanya bicara ke backend lewat REST (`VITE_API_URL`) dan ke Supabase hanya untuk Auth + Realtime. Express membatasi CORS ke origin frontend (`CORS_ORIGIN`).

## 3. Arsitektur

```
[React Web] ──REST──> [Express API] ──SQL──> [Supabase Postgres]
     │                    │  ▲
     │                    │  │ internal API (X-Internal-Token)
     │                    ▼  │
     │               [FastAPI AI Service]
     │                 ├─ Agent loop (LLM + function calling)
     │                 └─ Model klasifikasi (scikit-learn)
     │
     └── Supabase Realtime (subscribe agent_steps, pending_actions)
```

Aturan arsitektur:

- **Express adalah satu-satunya pintu untuk menulis data bisnis.** FastAPI membaca dan menulis data bisnis lewat endpoint internal Express, bukan langsung ke tabel bisnis. Pengecualian: FastAPI boleh menulis `agent_runs` dan `agent_steps` langsung ke Supabase untuk logging real-time.
- **Approval gate ditegakkan di Express.** Eksekusi aksi kritis hanya lewat `POST /api/approvals/:id/approve` oleh user ber-role `owner` dari bisnis yang sama.
- Frontend tidak pernah memegang service role key.

## 4. Skema database (minimum)

Semua tabel bisnis punya `business_id` dan RLS aktif.

- `businesses` (id, name, city, owner_id)
- `profiles` (id = auth.users.id, business_id, full_name, role: `owner`|`staff`)
- `products` (id, business_id, sku, name, category, price, cost, stock, min_stock, unit, is_active)
- `stock_movements` (id, product_id, type: `in`|`out`|`adjust`, qty, note, created_by, created_at)
- `customers` (id, business_id, name, phone, area, lat, lng)
- `suppliers` (id, business_id, name, contact, email, webhook_url, is_local)
- `sales` (id, business_id, customer_id, channel: `offline`|`whatsapp`|`online`, total, created_at)
- `sale_items` (id, sale_id, product_id, qty, price)
- `purchase_orders` (id, business_id, supplier_id, status: `draft`|`pending_approval`|`sent`|`rejected`|`received`, total, created_by_agent_run)
- `po_items` (id, po_id, product_id, qty, unit_cost)
- `promotions` (id, business_id, product_id, discount_pct, start_at, end_at, status: `draft`|`pending_approval`|`active`|`rejected`|`ended`)
- `agent_runs` (id, business_id, user_id, instruction, status: `planning`|`running`|`awaiting_approval`|`completed`|`failed`|`cancelled`, plan jsonb, summary, created_at)
- `agent_steps` (id, run_id, idx, type: `plan`|`tool_call`|`tool_result`|`reasoning`|`approval_request`|`final`, tool_name, input jsonb, output jsonb, status, duration_ms, created_at)
- `pending_actions` (id, run_id, business_id, action_type, payload jsonb, reason_from_agent, status: `pending`|`approved`|`rejected`|`executed`|`failed`, decided_by, decision_note, decided_at)
- `reports` (id, business_id, run_id, title, file_path, created_at)
- `audit_logs` (id, business_id, actor_type: `user`|`agent`, actor_id, action, detail jsonb, created_at)

Aktifkan Realtime untuk `agent_steps`, `agent_runs`, `pending_actions`.

Tambahan terhadap skema minimum (F2): kolom `business_id` juga ada di `stock_movements`, `sale_items`, `po_items`, `agent_steps` (RLS & filter Realtime seragam); `products.supplier_id` (supplier utama, dipakai `get_suppliers`); `agent_runs.error`; `purchase_orders.note/sent_at`; `reports.format` (`pdf`|`csv`). Frontend hanya punya hak SELECT (RLS per bisnis); semua penulisan lewat Express dengan service role. Helper RLS ada di schema `private`. Detail: `supabase/README.md`.

## 5. AI agent

### 5.1 Loop

```
1. Terima instruksi + konteks bisnis (nama usaha, tanggal hari ini).
2. PLAN   : LLM membuat rencana JSON [{step, goal, tool?}] → simpan ke agent_runs.plan + agent_steps(type=plan).
3. EXECUTE: per langkah, LLM memilih tool (function calling) → jalankan → simpan tool_call & tool_result.
4. ADAPT  : setelah tiap hasil tool, LLM boleh merevisi sisa rencana (catat sebagai step reasoning).
5. GATE   : jika tool termasuk KRITIS → buat pending_action, status run = awaiting_approval, STOP loop.
6. RESUME : setelah approve → Express mengeksekusi aksi → panggil FastAPI /agent/resume → lanjut.
            setelah reject  → resume dengan alasan penolakan → LLM replan.
7. FINAL  : ringkasan + daftar artefak (laporan, draf, aksi yang dieksekusi).
```

Batasan: maks. 10 tool call per run, timeout per tool 20 detik, total run 2 menit. Jika gagal, status `failed` dengan pesan jelas.

### 5.2 Tool registry

| Tool                                                 | Kategori   | Fungsi                                                                        |
| ---------------------------------------------------- | ---------- | ----------------------------------------------------------------------------- |
| `get_sales_summary(period, compare_previous)`        | read       | Omzet, jumlah transaksi, perbandingan periode                                 |
| `get_top_products(period, limit, order)`             | read       | Produk terlaris/terlemah                                                      |
| `get_stock_levels(filter)`                           | read       | Stok saat ini vs `min_stock`                                                  |
| `classify_products(product_ids?)`                    | read (ML)  | Panggil model → label `laris`/`stabil`/`lambat`/`berisiko_habis` + confidence |
| `forecast_stockout(product_ids?)`                    | read       | Estimasi hari sampai stok habis (rata-rata penjualan harian)                  |
| `get_sales_by_area(period)`                          | read       | Data agregat per area untuk peta                                              |
| `get_suppliers(product_id?)`                         | read       | Supplier yang menyediakan produk                                              |
| `generate_report(type, period)`                      | write-safe | Buat PDF/CSV → Supabase Storage → baris `reports`                             |
| `create_draft_po(supplier_id, items)`                | write-safe | Buat PO status `draft`                                                        |
| `create_draft_promo(product_id, discount_pct, days)` | write-safe | Buat promo status `draft`                                                     |
| `request_send_po(po_id)`                             | **KRITIS** | → pending_action `send_po` (webhook/email ke supplier)                        |
| `request_apply_promo(promo_id)`                      | **KRITIS** | → pending_action `apply_promo`                                                |
| `request_update_price(product_id, new_price)`        | **KRITIS** | → pending_action `update_price`                                               |
| `request_adjust_stock(product_id, qty, note)`        | **KRITIS** | → pending_action `adjust_stock`                                               |

Aturan tool:

- LLM **tidak boleh** menulis SQL. Semua tool berupa fungsi dengan parameter tervalidasi (pydantic).
- Tool kritis hanya membuat `pending_action`; eksekusinya ada di Express.
- Setiap `pending_action` wajib berisi `reason_from_agent` (alasan berbasis data) dan `payload` yang lengkap untuk ditampilkan di UI.
- Jawaban akhir agent harus merujuk angka dari hasil tool, bukan mengarang.

### 5.3 Model klasifikasi

- Fitur per produk (hitung dari data): rata-rata penjualan harian 7/30 hari, tren (slope), rasio stok/`min_stock`, hari sejak penjualan terakhir, margin, variasi harian.
- Label dataset sintetis dibuat dengan aturan + noise, lalu dilatih dengan RandomForest / GradientBoosting.
- Simpan artefak `.joblib`, endpoint `POST /ml/classify`.
- Laporkan metrik (accuracy, F1 per kelas) di README/proposal dengan jujur, termasuk catatan bahwa datanya sintetis.

### 5.4 System prompt agent (ringkas)

Agent berbahasa Indonesia, berperan sebagai asisten operasional UMKM. Wajib membuat rencana sebelum bertindak, memakai tool untuk setiap klaim berbasis data, tidak pernah menganggap aksi kritis sudah dilakukan sebelum disetujui, dan menjelaskan alasan setiap rekomendasi dengan angka.

## 6. API (Express) — minimum

Publik (butuh JWT Supabase):

- `GET/POST/PATCH/DELETE /api/products`, `/api/customers`, `/api/suppliers`
- `GET/POST /api/sales`, `POST /api/stock-movements`
- `GET /api/analytics/summary|top-products|trend|by-area|stockout`
- `POST /api/agent/runs` → teruskan ke FastAPI, kembalikan `run_id`
- `GET /api/agent/runs/:id`
- `GET /api/approvals?status=pending`
- `POST /api/approvals/:id/approve` (owner only) → eksekusi → audit log → resume agent
- `POST /api/approvals/:id/reject` (owner only, body: `note`) → resume agent dengan alasan
- `GET /api/reports`

Internal (header `X-Internal-Token`, hanya untuk FastAPI):

- `/internal/*`: endpoint baca data dan buat draf yang dipakai tool.

## 7. Environment variables

Buat `.env.example` di setiap app. **Jangan commit `.env`.**

- web: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL`
- api: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AI_SERVICE_URL`, `INTERNAL_TOKEN`, `CORS_ORIGIN`, `SUPPLIER_WEBHOOK_DEFAULT` (mis. webhook.site untuk demo)
- ai: `LLM_API_KEY`, `LLM_MODEL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `API_INTERNAL_URL`, `INTERNAL_TOKEN`

## 8. Data sintetis

- Script `supabase/seed/generate.py` (Faker locale `id_ID`) menghasilkan data untuk 1 bisnis demo (toko kue & camilan di Bontang): ±30 produk, 3–4 supplier (sebagian lokal), ±150 pelanggan dengan koordinat acak di sekitar Bontang, dan ±90 hari transaksi dengan pola musiman ringan (akhir pekan lebih ramai).
- Sisipkan **skenario demo**: 1–2 produk laris yang stoknya hampir habis di minggu terakhir (penjualan turun karena kehabisan), dan 2–3 produk lambat terjual.
- Tidak ada data pribadi asli.

## 9. Aturan kerja coding agent

- Kerjakan per fase (lihat `PROMPT.md` / instruksi user). Di akhir tiap fase: jalankan, uji, ringkas apa yang selesai.
- Commit kecil dengan pesan jelas (Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`).
- Jangan menambah dependency besar tanpa alasan. Catat setiap dependency utama + lisensinya di `docs/DEPENDENCIES.md` (dibutuhkan untuk pitch deck).
- Jangan menyembunyikan error. Tampilkan status gagal di UI dengan pesan manusiawi.
- Jangan menghapus atau melemahkan pemeriksaan role dan approval demi mempermudah.
- Semua teks UI berbahasa Indonesia baku. Istilah asing teknis boleh dipakai.
- Tulis komentar kode secukupnya. Tim harus bisa menjelaskan kode saat sesi tanya jawab final.
- Jika memakai potongan kode dari luar, cantumkan sumber dan pastikan lisensinya mengizinkan.

## 10. README (wajib menurut guidebook)

README root harus memuat: header proyek, fitur utama, tech stack (dengan versi), prasyarat, environment variables, cara menjalankan (getting started), contoh penggunaan, **kredensial demo**, lisensi & acknowledgments (termasuk deklarasi penggunaan AI tools).

## 11. Definition of Done (MVP)

- [ ] Login akun demo Owner & Staff berfungsi di deployment
- [ ] Dashboard & peta menampilkan data seed
- [ ] Instruksi "Kenapa penjualan minggu ini turun dan apa yang harus aku lakukan?" menghasilkan rencana yang terlihat, ≥3 tool call nyata, draf PO, dan pending approval
- [ ] Approve → PO terkirim (webhook terlihat diterima) → agent lanjut → ringkasan final
- [ ] Reject dengan alasan → agent replan
- [ ] Staff tidak bisa approve (diuji di backend)
- [ ] Laporan PDF/CSV terunduh
- [ ] Audit log mencatat semua keputusan
- [ ] README lengkap, `.env.example` ada, tidak ada secret di repo
