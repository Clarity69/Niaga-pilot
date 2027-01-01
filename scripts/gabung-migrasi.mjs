// Membuat supabase/semua-migrasi.sql dari supabase/migrations. Jalankan setiap kali migrasi berubah.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { root } from './umum.mjs';

const folder = path.join(root, 'supabase', 'migrations');
const files = readdirSync(folder)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const body = files
  .map((f) => `-- ===== ${f} =====\n${readFileSync(path.join(folder, f), 'utf8').trim()}\n`)
  .join('\n');
writeFileSync(
  path.join(root, 'supabase', 'semua-migrasi.sql'),
  `-- NiagaPilot: seluruh skema database dalam satu berkas, untuk proyek Supabase BARU (kosong).
-- Salin semua isinya ke SQL Editor Supabase, lalu tekan Run satu kali.
-- Berjalan dalam satu transaksi: bila ada yang gagal, tidak ada yang berubah.
-- Dibuat oleh scripts/gabung-migrasi.mjs. Jangan diubah langsung.

begin;

${body}
commit;
`,
);
console.log(`supabase/semua-migrasi.sql: ${files.length} migrasi digabung`);
