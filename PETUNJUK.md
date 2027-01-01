# Petunjuk menjalankan prototipe

Ikuti berurutan. Persiapan dilakukan sekali saja, setelah itu cukup langkah 5.

> **Disarankan memakai proyek Supabase yang baru dan kosong.** Bila `.env` sudah berisi proyek lama tim, baca dulu
> "Memakai database lama" di langkah 2.

## 1. Pasang program

| Program                                     | Versi                             | Catatan                                       |
| ------------------------------------------- | --------------------------------- | --------------------------------------------- |
| [Node.js](https://nodejs.org)               | 22.22 atau lebih baru (pilih LTS) |                                               |
| [Python](https://www.python.org/downloads/) | 3.12, 3.13, atau 3.14             | Di Windows centang **Add python.exe to PATH** |

Lalu buka terminal **di folder proyek ini** (yang berisi `README.md`). Di Windows: buka foldernya, ketik `powershell` di kolom alamat, tekan Enter.

## 2. Buat database

1. Di [supabase.com](https://supabase.com/dashboard) buat proyek baru (paket gratis cukup, wilayah Singapore).
2. Buka **SQL Editor**, tempel **seluruh** isi berkas `supabase/semua-migrasi.sql`, tekan **Run** satu kali. Bila ada peringatan bahwa kueri bisa merusak data, lanjutkan, karena proyeknya masih kosong.
3. Hasil yang benar: `Success. No rows returned`. Bila gagal, tidak ada yang berubah; jalankan lagi di proyek yang kosong.

**Memakai database lama.** Bila proyek Supabase tim sudah berisi tabel NiagaPilot, jangan jalankan `semua-migrasi.sql`. Jalankan hanya berkas di `supabase/migrations/` yang belum pernah dijalankan, berurutan, masing-masing satu kali: `20261226000010_receive_po.sql` (lewati bila fungsi `receive_purchase_order` sudah ada di **Database > Functions**), lalu `20270101000010_pos_produksi.sql`. Data lama tidak dihapus, dan data contoh masuk sebagai usaha terpisah dengan akun sendiri. Dua hal yang perlu diketahui:

- Versi aplikasi yang lama tidak bisa lagi menyimpan penjualan di database itu, jadi jangan lakukan bila versi lama masih dipakai atau sedang ditayangkan.
- Buat cadangan dulu bila datanya penting.

## 3. Isi kunci dan pasang dependensi

```
node scripts/siapkan.mjs
```

Skrip ini menanyakan empat hal dan menulis berkas `.env` sendiri. Nilai dari `.env` yang sudah ada ditawarkan lagi (tekan Enter), dan isi lamanya disimpan sebagai `.env.lama`:

| Yang ditanya                           | Di mana                                                                                  |
| -------------------------------------- | ---------------------------------------------------------------------------------------- |
| URL proyek                             | Supabase, **Project Settings > Data API**                                                |
| Publishable key (`sb_publishable_...`) | Supabase, **Project Settings > API Keys**                                                |
| Secret key (`sb_secret_...`)           | Tempat yang sama. **Rahasia.**                                                           |
| API key Gemini                         | [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Boleh dikosongkan dulu |

Tanpa API key Gemini, halaman Agent berjalan dalam **mode simulasi**: alurnya bisa dicoba penuh, tetapi itu bukan AI dan layar menyebutkannya. **Untuk video dan penilaian lomba, pakai API key sungguhan.** Jalankan `siapkan.mjs` lagi untuk menambahkannya; tekan Enter pada pertanyaan lain.

## 4. Isi data contoh

```
node scripts/isi-demo.mjs
```

Semua data yang masuk sintetis. Jalankan lagi kapan pun untuk mengembalikan demo ke awal (skrip meminta konfirmasi). Jalankan pada **hari demo**, supaya data "hari ini" terisi.

## 5. Jalankan

```
node scripts/jalankan.mjs
```

Buka <http://localhost:5173>. Tekan Ctrl+C untuk berhenti.

## Akun contoh

Halaman masuk punya tombol satu klik. Kata sandinya sama untuk ketiganya, dicetak di akhir `siapkan.mjs` dan tersimpan sebagai `DEMO_PASSWORD` di `backend/api/.env`.

| Akun                                              | Peran                                             |
| ------------------------------------------------- | ------------------------------------------------- |
| `pemilik.demo@example.com`                        | Pemilik: semua menu, agent, menyetujui rencana    |
| `dimas.demo@example.com`, `rani.demo@example.com` | Karyawan: kasir, pesanan, jumlah jadi, tutup hari |

## Coba satu hari penuh (sekitar 10 menit)

**Sebagai karyawan**

1. **Kasir.** Sentuh beberapa produk, pilih pembayaran, isi uang diterima, simpan. Kembalian tampil besar.
2. **Pesanan.** Catat Snack Box untuk hari buka berikutnya: jumlah box, isi per varian, total, uang muka.
3. **Produksi.** Isi kolom Tambah bila ada yang dibuat lagi hari ini.
4. **Produksi > Tutup hari.** Hitung sisa layak jual dan yang dibuang. Angka catatan dan selisihnya baru muncul setelah hitungan diisi, supaya hitungannya jujur.

**Sebagai pemilik**

5. **Ringkasan > Minta agent menyusun.** Atau tulis sendiri, misalnya `Besok jangan buat Arem Bukhari dulu, siapkan rencananya.`
6. Agent berhenti dan menunggu. Ubah angka di kolom **Dibuat** sesuai pertimbangan Anda, lalu **Setujui rencana**. Coba juga **Tolak & beri alasan**, misalnya `maksimal 120 buah`.
7. **Produksi > Rencana berikutnya.** Karyawan kini melihat angka yang Anda setujui.
8. **Log Aktivitas.** Semua keputusan dan pelakunya tercatat.

## Cara angka saran dihitung

```
saran = pesanan + max(0, perkiraan eceran - sisa layak jual)
```

Perkiraan eceran adalah rata-rata penjualan biasa pada maksimal 6 hari buka terakhir. Hitungan dilakukan server, bukan oleh AI. Agent hanya menerjemahkan kalimat pemilik menjadi batasan, lalu mengajukan. Ini **rata-rata sederhana, bukan prediksi yang sudah terbukti akurat**, jadi keputusan tetap di pemilik.

## Aturan yang perlu diketahui

- Order tetap bisa disimpan walau stok tercatat habis, karena jumlah jadi bisa terlambat dicatat. Order itu ditandai.
- Order hanya bisa dibatalkan pada hari yang sama. Karyawan hanya bisa membatalkan order yang ia catat sendiri.
- Lupa tutup hari kemarin? Tutup dulu sebelum order atau jumlah jadi pertama hari ini. Sesudah itu hari kemarin tidak bisa ditutup lagi, dan tidak ikut dihitung dalam rata-rata.
- Rencana dari agent yang belum disetujui sampai pukul 05.00 pada hari produksinya akan kedaluwarsa. Jamnya bisa diubah di Pengaturan. Tidak ada rencana yang disetujui otomatis.
- Total harga Snack Box ditulis manual karena mengikuti kesepakatan dengan pemesan.

## Keamanan

- **Secret key Supabase** membuka seluruh database. Jangan dikirim lewat chat, difoto, atau masuk GitHub. Bila pernah bocor, buat kunci baru di Supabase dan hapus yang lama.
- **Jangan berbagi akun pemilik.** Persetujuan hanya berarti bila akun pemilik dipegang pemilik. Kalau dipakai bersama, aplikasi tidak bisa tahu siapa yang menyetujui.
- Kata sandi demo ikut terkirim ke browser supaya tombol satu klik berfungsi. Itu aman hanya untuk usaha contoh. Untuk toko sungguhan kosongkan `VITE_DEMO_PASSWORD` dan hapus akun demo.
- Di Supabase, matikan pendaftaran umum: **Authentication > Sign In / Providers > Allow new users to sign up**.

## Yang belum ada

- Belum bisa dipakai saat internet mati. Bila jaringan putus ketika menyimpan, tombol "Simpan lagi" tidak membuat order dobel.
- Belum ada cetak struk dan pemindai barcode.
- Metode pembayaran uang muka belum dicatat, hanya jumlahnya.
- Bahan baku tidak dihitung, hanya jumlah produk jadi.
- Belum ada halaman untuk membuat akun karyawan baru.
- Alamat `localhost` hanya bisa dibuka di laptop yang menjalankannya. Untuk melihat tampilan HP, pakai mode perangkat di browser (F12, lalu Ctrl+Shift+M). Untuk HP sungguhan, aplikasi perlu di-_hosting_.

## Bila ada masalah

| Pesan                                                 | Yang dilakukan                                                                                                    |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `Port 5173 sedang dipakai`                            | Tutup terminal lain yang masih menjalankan aplikasi                                                               |
| `apakah supabase/semua-migrasi.sql sudah dijalankan?` | Ulangi langkah 2 pada proyek yang sama dengan URL di langkah 3                                                    |
| Tidak bisa masuk                                      | Ulangi langkah 4                                                                                                  |
| Agent: model sibuk atau kuota habis                   | Tunggu sebentar. Rencana tetap bisa disusun manual di **Produksi > Rencana berikutnya**                           |
| Agent: model tidak ditemukan                          | Ganti `LLM_MODEL` di `backend/ai/.env` sesuai [daftar model Gemini](https://ai.google.dev/gemini-api/docs/models) |
