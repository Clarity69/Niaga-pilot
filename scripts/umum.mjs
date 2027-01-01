import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const win = process.platform === 'win32';
export const dir = {
  api: path.join(root, 'backend', 'api'),
  ai: path.join(root, 'backend', 'ai'),
  web: path.join(root, 'frontend'),
};
export const python = path.join(dir.ai, '.venv', win ? 'Scripts\\python.exe' : 'bin/python');

export function stop(message) {
  console.error(`\n[BERHENTI] ${message}\n`);
  process.exit(1);
}

/** Jalankan perintah sampai selesai; berhenti dengan pesan jelas bila gagal. */
export function run(cmd, args, cwd, what, env = {}) {
  console.log(`\n> ${what}`);
  // Di Windows npm/npx adalah berkas .cmd, yang hanya bisa dijalankan lewat shell.
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: win && /^(npm|npx)$/.test(cmd),
    env: { ...process.env, PYTHONUTF8: '1', ...env },
  });
  if (res.error || res.status !== 0) stop(`${what} gagal. Baca pesan di atas.`);
}

export const start = (cmd, args, cwd) =>
  spawn(cmd, args, { cwd, env: { ...process.env, PYTHONUTF8: '1', PYTHONUNBUFFERED: '1' } });

export function readEnv(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .filter((l) => /^\s*[A-Z_]+=/.test(l))
      .map((l) => [
        l.slice(0, l.indexOf('=')).trim(),
        l
          .slice(l.indexOf('=') + 1)
          .trim()
          .replace(/^(["'])(.*)\1$/, '$2'),
      ]),
  );
}
