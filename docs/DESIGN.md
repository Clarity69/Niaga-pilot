# DESIGN.md — NiagaPilot

Panduan tampilan untuk coding agent. Gunakan Tailwind CSS. Token warna ada di `frontend/src/index.css` (`@theme`); jangan menulis warna acak di komponen.

## 1. Prinsip desain

1. **Agent harus transparan.** Pengguna selalu bisa melihat apa yang direncanakan, sedang dikerjakan, dan menunggu keputusan dari agent.
2. **Manusia yang memegang kendali.** Kartu approval adalah elemen paling menonjol di layar. Dampak aksinya harus jelas sebelum tombol ditekan.
3. **Ramah UMKM.** Bahasa sederhana, angka dalam Rupiah (`Rp1.250.000`), tanggal format Indonesia (`18 Des 2026`).
4. **Jujur.** Error dan kegagalan tool ditampilkan, tidak disembunyikan.

## 2. Token visual

Gaya: kertas netral, tinta tua, hijau daun, dan sedikit cokelat. Hijau hanya untuk tindakan dan keadaan terpilih, cokelat hanya untuk hal yang menunggu keputusan atau perlu perhatian. Sisanya netral, supaya angka dan tombol yang penting langsung terlihat.

### Warna

Nilai lengkap dalam OKLCH, terang dan gelap, ada di `frontend/src/index.css`. Mode gelap diturunkan ulang per token, bukan dibalik.

| Token                                   | Terang (kira-kira) | Pemakaian                                       |
| --------------------------------------- | ------------------ | ----------------------------------------------- |
| `primary-600`                           | `#2F6A45`          | Tombol utama, menu aktif, batang hari ini       |
| `primary-50`                            | `#EDF6EF`          | Latar keadaan terpilih                          |
| `accent-500` / `accent-700`             | `#C08A4A`          | Menunggu keputusan, peringatan (700 untuk teks) |
| `success-600`, `danger-600`, `info-600` |                    | Status saja, selalu disertai teks atau ikon     |
| `ink-900` / `ink-700` / `ink-500`       |                    | Teks utama, pendukung, keterangan               |
| `surface`, `canvas`, `well`, `border`   |                    | Kartu, latar halaman, latar isian, garis        |

Kontras teks minimal WCAG AA di kedua mode.

### Tipografi

- Judul halaman dan nama usaha: **Playfair Display** (`font-display`). Hanya di sana.
- Semua isi, label, dan angka: **Plus Jakarta Sans**. Angka memakai `tabular-nums`.
- Skala dari 16px dengan rasio 1,2; isi tabel `text-sm`, keterangan `text-xs`.

### Spasi & bentuk

- Grid 4px, kartu `p-5`, jarak antar-section `gap-6`.
- Kartu `rounded-2xl` (12px), tombol dan input `rounded-xl` (9px), badge bulat penuh.
- Kartu memakai garis tipis tanpa bayangan; `shadow-lg` hanya untuk modal dan toast.
- Ikon dari `components/icons`, 16-20px.

## 3. Layout

- **Laptop (≥1024px)**: sidebar 240px dengan nama usaha, menu dikelompokkan (Harian, Keputusan pemilik, Data usaha), konten di kanan.
- **HP**: bar atas, drawer untuk semua menu, dan bar bawah berisi empat menu harian: Kasir, Pesanan, Produksi, Penjualan.
- Header halaman: judul, satu kalimat penjelasan, aksi utama di kanan.
- Tab memakai `components/ui/TabBar.tsx` (garis bawah). Filter memakai tombol pil.

## 4. Halaman

| Halaman           | Isi utama                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Login**         | Dua akun demo sekali sentuh, lalu form email                                                                       |
| **Kasir**         | Tombol produk, panel order, pembayaran, kembalian                                                                  |
| **Pesanan**       | Snack Box dan pesanan besar per tanggal ambil                                                                      |
| **Produksi**      | Tab Hari ini (jumlah jadi, tutup hari), Rencana berikutnya, Riwayat                                                |
| **Penjualan**     | Uang masuk hari ini per metode, riwayat order, pembatalan                                                          |
| **Ringkasan**     | Langkah berikutnya untuk pemilik; omzet 7 hari dengan batang harian; paling banyak dibuang dan paling sering habis |
| **Agent**         | Lihat §5                                                                                                           |
| **Persetujuan**   | Kartu persetujuan (tab Menunggu dan Riwayat)                                                                       |
| **Produk & Stok** | Menu, harga, stok barang yang tidak dibuat harian                                                                  |
| **Laporan**       | Laporan PDF dan CSV                                                                                                |
| **Log Aktivitas** | Jejak aksi agent dan pengguna                                                                                      |

Aturan perilaku yang mengikuti kebiasaan pemakai:

- Kasir: satu tangan, satu sentuhan per produk. Stok kurang memberi tanda, tidak menghalangi order.
- Tutup hari: angka catatan baru tampil setelah hasil hitung diisi, supaya hitungannya jujur.
- Form yang sudah diisi tidak tertutup karena layar di luarnya tersentuh.
- Setelah order tersimpan, kembalian tampil di bagian atas layar.

## 5. Agent

- Kotak instruksi dengan contoh kalimat yang benar-benar didukung.
- Kiri: instruksi, kemajuan, lalu kartu persetujuan. Ringkasan tampil setelah agent selesai.
- Kanan: tab **Langkah kerja** (status tiap langkah) dan **Catatan alat** (nama alat, input, output, durasi).
- Mode simulasi selalu diberi label "bukan AI".
- Animasi masuk 150ms dan mati pada `prefers-reduced-motion`.

## 6. Kartu Approval (komponen kunci)

Urutan isi: status dan jenis aksi, tanggal produksi, pesanan yang sudah dihitung, hal yang perlu diperhatikan, tabel saran dengan kolom koreksi, total dan perkiraan modal, alasan agent, dampak dan batas waktu, lalu tombol Tolak dan Setujui.

- Tombol "Setujui" berwarna `primary`, sedangkan "Tolak" berupa outline `danger`.
- "Tolak" membuka textarea alasan (wajib, min. 5 karakter) dengan contoh: "modal maksimal Rp400.000".
- Setelah diputuskan, kartu berubah status (hijau/merah) dan menampilkan siapa yang memutuskan serta kapan.
- Untuk Staff: tombol dinonaktifkan dengan keterangan "Hanya pemilik usaha yang dapat menyetujui".
- Tampilkan juga di Agent Workspace (inline) dan di halaman Persetujuan.

## 7. State & feedback

- **Loading**: skeleton untuk kartu/tabel; spinner hanya untuk tombol.
- **Empty state**: ilustrasi ikon sederhana + kalimat + aksi (mis. "Belum ada laporan. Minta agent membuat laporan mingguan.").
- **Error**: banner merah dengan pesan manusiawi + tombol "Coba lagi"; detail teknis bisa dibuka.
- **Toast**: kanan atas, 4 detik, untuk konfirmasi aksi.

## 8. Peta (Leaflet, fitur lama, tersembunyi)

- Tile OpenStreetMap dengan atribusi yang tampil.
- Pusat default di Bontang; zoom 13.
- Marker berwarna `primary`, dikelompokkan (cluster); popup berisi nama area, jumlah pelanggan, dan total belanja.
- Legenda kecil di pojok.

## 9. Aksesibilitas

- Semua tombol ikon punya `aria-label`.
- Fokus keyboard terlihat (`focus-visible:ring-2 ring-focus`).
- Target sentuh minimal 44px di mobile.
- Status tidak hanya ditunjukkan dengan warna; selalu sertakan ikon atau teks.

## 10. Poster & screenshot

Gunakan warna dan huruf yang sama di proposal, poster (1080×1350), dan aplikasi. Layar yang disiapkan: Kasir, Tutup hari, Agent dengan kartu persetujuan, Ringkasan, dan Laporan. Pakai data demo sintetis.
