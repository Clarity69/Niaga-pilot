// Menjalankan API (4000), layanan agent (8000), dan tampilan (5173) sekaligus. Ctrl+C menghentikan semuanya.
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { dir, python, start, stop } from './umum.mjs';

for (const d of Object.values(dir))
  if (!existsSync(path.join(d, '.env')))
    stop('Berkas .env belum ada. Jalankan dulu: node scripts/siapkan.mjs');

const busy = (port) =>
  new Promise((done) => {
    const s = net.connect({ port, host: '127.0.0.1' });
    s.once('connect', () => (s.destroy(), done(true)));
    s.once('error', () => done(false));
  });
for (const port of [4000, 8000, 5173])
  if (await busy(port))
    stop(`Port ${port} sedang dipakai program lain. Tutup program itu lalu coba lagi.`);

const node = process.execPath;
// Layanan agent hanya mendengar di komputer ini; yang boleh memanggilnya cuma API.
const services = {
  API: start(node, ['node_modules/tsx/dist/cli.mjs', '--env-file=.env', 'src/index.ts'], dir.api),
  AGENT: start(
    python,
    ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000'],
    dir.ai,
  ),
  WEB: start(node, ['node_modules/vite/bin/vite.js', '--port', '5173', '--strictPort'], dir.web),
};

let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  for (const p of Object.values(services)) p.kill();
  setTimeout(() => process.exit(code), 800);
}
for (const [name, p] of Object.entries(services)) {
  const print = (buf) => {
    for (const line of String(buf).split(/\r?\n/))
      if (line.trim()) console.log(`[${name}] ${line}`);
  };
  p.stdout.on('data', print);
  p.stderr.on('data', print);
  p.on('error', (e) => (console.error(`[${name}] ${e.message}`), shutdown(1)));
  p.on('exit', (code) => {
    if (!stopping)
      console.error(`\n[BERHENTI] ${name} mati (kode ${code}). Baca pesan [${name}] di atas.`);
    shutdown(1);
  });
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

for (let i = 0; i < 90 && !stopping; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  if ((await busy(4000)) && (await busy(8000)) && (await busy(5173))) {
    console.log('\nSIAP. Buka http://localhost:5173 (Ctrl+C untuk berhenti)\n');
    break;
  }
}
