# PRD — NiagaPilot

> Dokumen rancangan awal. Lingkup terbaru (1 Jan 2027, rencana produksi harian) ada di `README.md`.

> Product Requirements Document
> Nama produk sementara: **NiagaPilot** (boleh diganti; ganti juga di semua dokumen).
> Kompetisi: Tech League 2026 — cabang Software Development (GDG on Campus IPB).
> Tema: _Agentic Era: Human-AI Collaboration in the Digital Economy_.
> Fokus: Economy & Digital Empowerment — digitalisasi UMKM (SDG 8: Decent Work and Economic Growth).
> Dokumen acuan wajib: guidebook lomba di `docs/guidebook.pdf`. Jika ada yang bertentangan, guidebook yang menang.

---

## 1. Ringkasan

NiagaPilot adalah aplikasi web manajemen UMKM yang dilengkapi **AI agent operasional**. Pemilik usaha cukup memberi instruksi tingkat tinggi (contoh: _"Kenapa penjualan minggu ini turun, dan apa yang harus aku lakukan?"_). Agent lalu:

1. menyusun rencana kerja (sub-tugas),
2. menjalankan tool: query database, analisis penjualan, model klasifikasi produk, pembuatan laporan, pembuatan draf PO/promo,
3. **berhenti di approval gate** sebelum aksi kritis (kirim PO ke supplier, terapkan diskon, ubah harga, koreksi stok),
4. melanjutkan atau menyusun ulang rencana setelah pemilik menyetujui atau menolak (dengan alasan).

## 2. Latar belakang masalah

- Banyak UMKM masih mencatat penjualan dan stok secara manual (buku, catatan HP, chat).
- Pemilik sulit mengetahui produk mana yang laris, lambat terjual, atau akan habis. Akibatnya stok kosong saat permintaan tinggi dan modal tertahan di barang yang tidak laku.
- Aplikasi kasir atau POS yang ada umumnya hanya mencatat dan menampilkan grafik, tanpa membantu **mengambil dan menjalankan keputusan**.
- Pemilik UMKM juga tidak mau menyerahkan keputusan soal uang sepenuhnya ke AI. Dibutuhkan kolaborasi: AI mengerjakan, manusia memutuskan.

> Catatan: angka statistik UMKM di proposal wajib bersumber (IEEE). Jangan mengarang angka.

## 3. Tujuan & keterkaitan tema

| Target tema                        | Bagaimana NiagaPilot memenuhinya                                      |
| ---------------------------------- | --------------------------------------------------------------------- |
| Meningkatkan efisiensi operasional | Agent mengotomasi analisis, restock, dan laporan                      |
| Membantu pengelolaan usaha         | Pencatatan penjualan, stok, pelanggan, dan supplier dalam satu tempat |
| Meningkatkan daya saing UMKM       | Keputusan berbasis data dan klasifikasi performa produk               |
| Memperluas akses pasar             | Peta sebaran pelanggan dan rekomendasi area promosi                   |
| Mendorong ekonomi lokal            | Prioritas supplier lokal dan insight per wilayah                      |

## 4. Pengguna

- **Pemilik UMKM (Owner)**, pengguna utama. Memberi instruksi ke agent dan menyetujui atau menolak aksi kritis.
- **Staf/Kasir (Staff)**. Mencatat penjualan dan stok, bisa melihat dashboard, **tidak bisa** menyetujui aksi kritis.

Persona demo: _Bu Sari_, pemilik toko kue dan camilan rumahan di Bontang dengan 25–40 produk, 3 supplier, dan penjualan offline + pesanan WhatsApp.

## 5. Ruang lingkup

### 5.1 MVP (wajib selesai sebelum 6 Jan 2027, 23:59 WIB)

1. Autentikasi (Supabase Auth) dengan role Owner/Staff dan akun demo.
2. Manajemen produk & stok (CRUD, riwayat mutasi stok).
3. Pencatatan penjualan (transaksi + item).
4. Data pelanggan (dengan koordinat sintetis untuk peta) dan data supplier.
5. Dashboard analisis: omzet, produk terlaris, tren harian/mingguan, kategori, prediksi stok habis (Recharts).
6. Peta sebaran pelanggan/penjualan (Leaflet).
7. **Agent Workspace**: input instruksi, rencana kerja yang terlihat, log tool call real-time, hasil akhir.
8. **Approval Center**: antrean aksi kritis yang menunggu persetujuan, dengan opsi Setujui / Tolak + alasan.
9. Draf Purchase Order dan pengiriman PO ke supplier (webhook/email, setelah approval).
10. Draf promo/diskon dan penerapannya (setelah approval).
11. Laporan otomatis (PDF/CSV) yang tersimpan di Supabase Storage.
12. Model klasifikasi performa produk (FastAPI): `laris` / `stabil` / `lambat` / `berisiko_habis`.
13. Audit log semua aksi agent dan keputusan manusia.
14. Seed data sintetis ±3 bulan transaksi.

### 5.2 Di luar MVP (roadmap, cukup ditulis di proposal)

- Integrasi marketplace sungguhan (Shopee/Tokopedia), integrasi QRIS sungguhan
- WhatsApp Business API
- Multi-cabang, aplikasi mobile
- Forecasting deret waktu yang lebih canggih

## 6. User stories utama

- Sebagai Owner, saya ingin bertanya ke agent _"kenapa penjualan turun?"_ agar mendapat penyebab dan rekomendasi yang langsung bisa dieksekusi.
- Sebagai Owner, saya ingin agent menyiapkan draf PO untuk produk yang hampir habis, dan PO itu **tidak terkirim** sebelum saya setujui.
- Sebagai Owner, saya ingin menolak usulan agent dengan alasan (mis. "budget maksimal 500 ribu") agar agent menyusun ulang rencananya.
- Sebagai Owner, saya ingin melihat langkah apa saja yang dikerjakan agent dan data apa yang dipakainya.
- Sebagai Owner, saya ingin laporan mingguan dibuat otomatis.
- Sebagai Staff, saya ingin mencatat penjualan dengan cepat.
- Sebagai Owner, saya ingin melihat di peta wilayah mana pelanggan saya terkonsentrasi.

## 7. Kebutuhan fungsional AI agent (pemetaan ke 4 kriteria lomba)

### K1 — Bukan sekadar chatbot

- Setiap run agent wajib menghasilkan **artefak atau aksi sistem**: laporan, draf PO, draf promo, atau perubahan data (via approval). Jawaban teks saja tidak dianggap selesai.

### K2 — Tool calling

Agent memanggil tool terprogram (detail di `AGENT.md`), antara lain:

- query database penjualan, stok, pelanggan, dan supplier (parameterized, **bukan raw SQL dari LLM**),
- memanggil model klasifikasi (FastAPI),
- membuat dan menyimpan file laporan ke Supabase Storage,
- membuat draf PO/promo di database,
- memicu webhook/email ke supplier (aksi kritis).

### K3 — Reasoning & task decomposition

- Agent membuat **rencana** (daftar langkah) sebelum eksekusi, disimpan dan ditampilkan di UI.
- Agent bisa adaptif: jika hasil tool tidak sesuai harapan (mis. stok aman), langkah berikutnya diubah.
- Setelah penolakan, agent **replan** dengan memperhitungkan alasan penolakan.

### K4 — Human-in-the-loop

- Tool kritis **tidak pernah dieksekusi langsung oleh agent**. Agent hanya membuat `pending_action`.
- Eksekusi hanya terjadi melalui endpoint approval yang dipanggil manusia dengan role Owner.
- Penegakan dilakukan di backend (Express), bukan hanya di UI.
- Semua keputusan tercatat di audit log.

## 8. Kebutuhan non-fungsional

- **Keamanan**: Supabase RLS per `business_id`; service role key hanya di server; token internal antar-service; validasi input (zod / pydantic).
- **Keandalan demo**: agent punya batas langkah (maks. 10) dan timeout. Error ditampilkan jujur di UI, bukan disembunyikan.
- **Performa**: dashboard < 2 detik untuk data seed; status langkah agent tampil real-time (Supabase Realtime).
- **Bahasa**: UI berbahasa Indonesia yang baik dan benar.
- **Data**: semua data pribadi sintetis (aturan lomba).
- **Lisensi**: semua library dicatat beserta lisensinya (untuk pitch deck).

## 9. Metrik keberhasilan (untuk proposal)

- Waktu menyusun rencana restock: manual vs dengan agent.
- Persentase usulan agent yang disetujui tanpa revisi.
- Jumlah kejadian stok habis yang terdeteksi lebih awal (simulasi data seed).
- Akurasi model klasifikasi pada data uji sintetis (laporkan metrik dengan jujur).

## 10. Deliverable lomba yang dipengaruhi produk

- Live deployment dengan akun demo (tanpa login atau dengan akun demo).
- Repo publik + README lengkap (lihat `AGENT.md` §README).
- Video demo 90 detik–3 menit, 1 take: menampilkan alur penuh, tool call nyata, dan approval gate.
- Screenshot 3–6 untuk lampiran proposal; poster dengan QR.
- **Project freeze** setelah submit 6 Jan 2027. Tidak ada perubahan fitur, kode, atau arsitektur.

## 11. Timeline kerja (WIB)

| Tanggal   | Target                                                         |
| --------- | -------------------------------------------------------------- |
| 18–20 Des | Setup monorepo, skema DB + migrasi, seed sintetis, auth        |
| 21–24 Des | CRUD produk/stok/penjualan/pelanggan/supplier, dashboard, peta |
| 25–28 Des | FastAPI: model klasifikasi + agent loop + tools                |
| 29–31 Des | Approval Center, eksekusi aksi kritis, audit log, laporan      |
| 1–3 Jan   | Polish UI, error handling, deploy, README                      |
| 4–5 Jan   | Uji end-to-end, rekam video, poster, finalisasi proposal       |
| 6 Jan     | Submit (jangan mepet jam 23:59)                                |

## 12. Risiko

| Risiko                              | Mitigasi                                                               |
| ----------------------------------- | ---------------------------------------------------------------------- |
| Kuota/limit API LLM habis saat demo | Cache hasil, akun cadangan, video backup                               |
| Agent berhalusinasi                 | Tool berbasis data, jawaban wajib merujuk hasil tool, validasi output  |
| Serverless timeout untuk agent loop | FastAPI di-deploy di layanan non-serverless (Render/Railway/Cloud Run) |
| Waktu sempit                        | Patuhi scope MVP, fitur roadmap cukup ditulis                          |
