# DESIGN.md — NiagaPilot

Panduan tampilan untuk coding agent. Gunakan Tailwind CSS. Simpan token warna di `tailwind.config` dan jangan menulis hex acak di komponen.

## 1. Prinsip desain

1. **Agent harus transparan.** Pengguna selalu bisa melihat apa yang direncanakan, sedang dikerjakan, dan menunggu keputusan dari agent.
2. **Manusia yang memegang kendali.** Kartu approval adalah elemen paling menonjol di layar. Dampak aksinya harus jelas sebelum tombol ditekan.
3. **Ramah UMKM.** Bahasa sederhana, angka dalam Rupiah (`Rp1.250.000`), tanggal format Indonesia (`18 Des 2026`).
4. **Jujur.** Error dan kegagalan tool ditampilkan, tidak disembunyikan.

## 2. Token visual

### Warna

| Token         | Hex       | Pemakaian                                          |
| ------------- | --------- | -------------------------------------------------- |
| `primary-600` | `#0F766E` | Tombol utama, link aktif (teal: tepercaya, tenang) |
| `primary-50`  | `#F0FDFA` | Latar sorotan                                      |
| `accent-500`  | `#F59E0B` | Status _menunggu approval_, highlight agent        |
| `success-600` | `#16A34A` | Disetujui, berhasil, stok aman                     |
| `danger-600`  | `#DC2626` | Ditolak, gagal, stok kritis                        |
| `info-600`    | `#2563EB` | Tool call sedang berjalan                          |
| `ink-900`     | `#0F172A` | Teks utama                                         |
| `ink-500`     | `#64748B` | Teks sekunder                                      |
| `surface`     | `#FFFFFF` | Kartu                                              |
| `canvas`      | `#F8FAFC` | Latar halaman                                      |
| `border`      | `#E2E8F0` | Garis                                              |

Warna grafik (Recharts), berurutan: `#0F766E`, `#F59E0B`, `#2563EB`, `#DB2777`, `#7C3AED`, `#64748B`.
Label klasifikasi: `laris` hijau, `stabil` biru, `lambat` abu, `berisiko_habis` merah.

Kontras teks minimal WCAG AA.

### Tipografi

- Font: **Plus Jakarta Sans** (Google Fonts), fallback `system-ui`.
- Skala: `text-xs` 12, `text-sm` 14 (default isi tabel), `text-base` 16, `text-lg` 18, `text-xl` 20, `text-2xl` 24 (judul halaman), `text-3xl` 30 (angka KPI).
- Angka dan nominal memakai `tabular-nums`.

### Spasi & bentuk

- Grid 4px; padding kartu `p-5`; jarak antar-section `gap-6`.
- Radius: kartu `rounded-2xl`, tombol/input `rounded-xl`, badge `rounded-full`.
- Bayangan: `shadow-sm` untuk kartu; `shadow-lg` hanya untuk modal.
- Ikon: `lucide-react`, ukuran 18–20px.

## 3. Layout

- **Desktop (≥1024px)**: sidebar kiri 240px (logo, navigasi, nama usaha, user), konten di kanan dengan max-width 1280px.
- **Tablet/mobile**: sidebar menjadi drawer dan muncul bottom bar untuk 4 menu utama (Dashboard, Agent, Approval, Penjualan).
- Header halaman: judul + deskripsi singkat + aksi utama di kanan.
- Badge jumlah approval pending tampil di menu "Persetujuan" (warna `accent`).

## 4. Halaman

| Halaman           | Isi utama                                                                                                                                                                                                                                                |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Login**         | Form email/password, tombol "Masuk sebagai Demo Owner" dan "Demo Staff"                                                                                                                                                                                  |
| **Dashboard**     | 4 KPI (omzet minggu ini, transaksi, produk terjual, produk stok kritis) dengan perbandingan minggu lalu; grafik tren omzet (line); produk terlaris (bar); penjualan per kategori (donut); daftar stok kritis; kartu "Tanya Agent" berisi saran instruksi |
| **Agent**         | Lihat §5                                                                                                                                                                                                                                                 |
| **Persetujuan**   | Daftar kartu approval (tab: Menunggu / Riwayat)                                                                                                                                                                                                          |
| **Penjualan**     | Tabel transaksi + filter tanggal/channel, tombol "Catat Penjualan" (modal cepat)                                                                                                                                                                         |
| **Produk & Stok** | Tabel produk dengan badge klasifikasi, stok vs minimum (progress bar), riwayat mutasi                                                                                                                                                                    |
| **Pelanggan**     | Peta Leaflet (marker cluster / heatmap per area) + tabel pelanggan                                                                                                                                                                                       |
| **Supplier & PO** | Daftar supplier (badge "Lokal"), daftar PO dengan status                                                                                                                                                                                                 |
| **Laporan**       | Daftar laporan yang dibuat agent, tombol unduh                                                                                                                                                                                                           |
| **Log Aktivitas** | Audit log dengan filter aktor (Agent/User)                                                                                                                                                                                                               |

## 5. Agent Workspace (halaman terpenting)

Layout dua kolom di desktop:

**Kiri (60%) — percakapan & hasil**

- Kotak instruksi besar dengan placeholder: _"Contoh: Kenapa penjualan minggu ini turun, dan apa yang harus aku lakukan?"_
- Chip saran instruksi (3–4 contoh).
- Ringkasan final agent dalam format kartu: temuan (dengan angka), tindakan yang sudah dilakukan, artefak (link laporan/draf), dan aksi yang menunggu persetujuan.

**Kanan (40%) — Timeline eksekusi**

- Bagian "Rencana": daftar langkah bernomor dengan status ikon (⏳ menunggu, 🔵 berjalan, ✅ selesai, ⚠️ gagal, ✋ butuh persetujuan).
- Bagian "Log tool": tiap tool call tampil sebagai item yang bisa dibuka (_collapsible_) berisi nama tool (font mono), input ringkas, output ringkas (tabel kecil/angka), dan durasi.
- Update real-time lewat Supabase Realtime, dengan animasi masuk halus (fade/slide 150ms). Hormati `prefers-reduced-motion`.
- Jika rencana direvisi, tampilkan label "Rencana diperbarui" beserta alasannya.

## 6. Kartu Approval (komponen kunci)

```
┌──────────────────────────────────────────────┐
│ ✋ Menunggu persetujuan        [Kirim PO]     │  ← badge accent + jenis aksi
│ Kirim PO ke CV Tepung Jaya (supplier lokal)  │
│                                              │
│ Isi: Tepung terigu 25 kg · Gula pasir 10 kg  │
│ Total: Rp1.150.000                           │
│                                              │
│ Alasan agent:                                │
│ "Brownies terjual 42/minggu, stok tinggal 3. │
│  Diperkirakan habis dalam 1 hari."           │
│                                              │
│ Dampak: PO akan dikirim ke supplier dan      │
│ tidak bisa dibatalkan otomatis.              │
│                                              │
│ [ Tolak & beri alasan ]   [ Setujui & kirim ]│
└──────────────────────────────────────────────┘
```

- Tombol "Setujui" berwarna `primary`, sedangkan "Tolak" berupa outline `danger`.
- "Tolak" membuka textarea alasan (wajib, min. 5 karakter) dengan contoh: "Budget maksimal Rp500.000".
- Setelah diputuskan, kartu berubah status (hijau/merah) dan menampilkan siapa yang memutuskan serta kapan.
- Untuk Staff: tombol dinonaktifkan dengan keterangan "Hanya pemilik usaha yang dapat menyetujui".
- Tampilkan juga di Agent Workspace (inline) dan di halaman Persetujuan.

## 7. State & feedback

- **Loading**: skeleton untuk kartu/tabel; spinner hanya untuk tombol.
- **Empty state**: ilustrasi ikon sederhana + kalimat + aksi (mis. "Belum ada laporan. Minta agent membuat laporan mingguan.").
- **Error**: banner merah dengan pesan manusiawi + tombol "Coba lagi"; detail teknis bisa dibuka.
- **Toast**: kanan atas, 4 detik, untuk konfirmasi aksi.

## 8. Peta (Leaflet)

- Tile OpenStreetMap dengan atribusi yang tampil.
- Pusat default di Bontang; zoom 13.
- Marker berwarna `primary`, dikelompokkan (cluster); popup berisi nama area, jumlah pelanggan, dan total belanja.
- Legenda kecil di pojok.

## 9. Aksesibilitas

- Semua tombol ikon punya `aria-label`.
- Fokus keyboard terlihat (`focus-visible:ring-2 ring-primary-600`).
- Target sentuh minimal 44px di mobile.
- Status tidak hanya ditunjukkan dengan warna; selalu sertakan ikon atau teks.

## 10. Poster & screenshot

Gunakan warna dan font yang sama supaya proposal, poster (1080×1350), dan aplikasi konsisten. Untuk screenshot, siapkan layar: Dashboard, Agent Workspace saat berjalan, Kartu Approval, Peta Pelanggan, dan Laporan.
