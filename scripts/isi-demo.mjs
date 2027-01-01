// Mengisi usaha contoh dengan data sintetis. Argumen diteruskan, mis. --dry-run.
import { existsSync } from 'node:fs';
import { python, root, run, stop } from './umum.mjs';

if (!existsSync(python)) stop('Jalankan dulu: node scripts/siapkan.mjs');
run(
  python,
  ['supabase/seed/generate.py', ...process.argv.slice(2)],
  root,
  'Mengisi data demo sintetis',
);
