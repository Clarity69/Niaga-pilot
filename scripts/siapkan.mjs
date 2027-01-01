// Persiapan sekali saja: menanyakan kunci, menulis tiga berkas .env, dan memasang dependensi.
// Pakai: node scripts/siapkan.mjs          (jawaban lama dipakai lagi bila .env sudah ada)
//        node scripts/siapkan.mjs --env    (hanya menulis .env, tanpa memasang dependensi)
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { dir, python, readEnv, run, stop, win } from './umum.mjs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 22))
  stop(`Node.js ${process.versions.node} terlalu lama. Pasang versi LTS terbaru dari nodejs.org.`);

// Nilai contoh dari .env.example bukan jawaban, jadi tidak ditawarkan atau dipakai lagi
const placeholder = (v) => !v || /YOUR-PROJECT|^your-|change-me|_xxx$|your-id/.test(v);
const filled = (env) => Object.fromEntries(Object.entries(env).filter(([, v]) => !placeholder(v)));
const old = filled({
  ...readEnv(path.join(dir.web, '.env')),
  ...readEnv(path.join(dir.ai, '.env')),
  ...readEnv(path.join(dir.api, '.env')),
});
const rl = createInterface({ input: process.stdin, output: process.stdout });
const mask = (v) => (v.length > 14 ? `${v.slice(0, 12)}...` : v);
async function ask(name, question, check) {
  const preset = process.env[name];
  const saved = old[name];
  for (;;) {
    const answer =
      preset ??
      ((
        await rl.question(
          `${question}${saved ? `\n  [Enter = pakai yang tersimpan: ${mask(saved)}]` : ''}\n  > `,
        )
      ).trim() ||
        saved ||
        '');
    const error = check(answer);
    if (!error) return answer;
    if (preset !== undefined) stop(`${name}: ${error}`);
    console.log(`  ! ${error}`);
  }
}

console.log('Ambil nilai ini di Supabase: Project Settings > API Keys (dan Data API untuk URL).\n');
const url = (
  await ask('SUPABASE_URL', '1. URL proyek Supabase (https://xxxx.supabase.co)', (v) =>
    /^https:\/\/[^/\s]+\/?$|^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(v)
      ? null
      : 'Isi URL lengkap, tanpa /rest/v1.',
  )
).replace(/\/$/, '');
const publicKey = await ask(
  'VITE_SUPABASE_ANON_KEY',
  '2. Publishable key (sb_publishable_..., boleh terlihat di browser)',
  (v) =>
    v.startsWith('sb_secret_')
      ? 'Ini secret key. Yang diminta di sini publishable key.'
      : isServiceJwt(v)
        ? 'Ini kunci service_role. Yang diminta di sini publishable/anon key.'
        : /^(sb_publishable_|eyJ)/.test(v)
          ? null
          : 'Harus diawali sb_publishable_ (atau anon key lama).',
);
const secretKey = await ask(
  'SUPABASE_SERVICE_ROLE_KEY',
  '3. Secret key (sb_secret_..., RAHASIA, jangan dibagikan)',
  (v) =>
    /^sb_secret_/.test(v) || isServiceJwt(v)
      ? null
      : 'Harus diawali sb_secret_ (atau kunci service_role lama).',
);
const llmKey = await ask(
  'LLM_API_KEY',
  '4. API key Gemini dari aistudio.google.com/apikey (kosongkan untuk mode simulasi tanpa AI)',
  () => null,
);
rl.close();

/** Kunci lama berbentuk JWT; perannya terbaca di isinya. */
function isServiceJwt(v) {
  try {
    return JSON.parse(Buffer.from(v.split('.')[1], 'base64url').toString()).role === 'service_role';
  } catch {
    return false;
  }
}

const token =
  old.INTERNAL_TOKEN?.length >= 32 ? old.INTERNAL_TOKEN : randomBytes(32).toString('hex');
const demo =
  old.DEMO_PASSWORD?.length >= 10 ? old.DEMO_PASSWORD : `Arem-${randomBytes(6).toString('hex')}`;
const keep = (name, fallback) => old[name] ?? fallback;
// Berkas berisi rahasia hanya bisa dibaca pemilik akun komputer (diabaikan di Windows)
const write = (folder, lines) => {
  const file = path.join(folder, '.env');
  // Isi lama disimpan sekali sebagai cadangan; pola .env.* diabaikan Git
  if (existsSync(file) && !existsSync(`${file}.lama`)) copyFileSync(file, `${file}.lama`);
  writeFileSync(file, lines.join('\n') + '\n', { mode: 0o600 });
  console.log(`  ditulis: ${path.relative(process.cwd(), file)}`);
};
write(dir.api, [
  'PORT=4000',
  `CORS_ORIGIN=${keep('CORS_ORIGIN', 'http://localhost:5173')}`,
  `SUPABASE_URL=${url}`,
  `SUPABASE_SERVICE_ROLE_KEY=${secretKey}`,
  'AI_SERVICE_URL=http://127.0.0.1:8000',
  `INTERNAL_TOKEN=${token}`,
  `AGENT_RUNS_PER_HOUR=${keep('AGENT_RUNS_PER_HOUR', '12')}`,
  `DEMO_PASSWORD=${demo}`,
  `LEGACY_FEATURES=${keep('LEGACY_FEATURES', 'false')}`,
  ...(old.SUPPLIER_WEBHOOK_DEFAULT
    ? [`SUPPLIER_WEBHOOK_DEFAULT=${old.SUPPLIER_WEBHOOK_DEFAULT}`]
    : []),
]);
write(dir.ai, [
  `LLM_PROVIDER=${llmKey ? 'gemini' : 'simulasi'}`,
  `LLM_API_KEY=${llmKey}`,
  `LLM_MODEL=${keep('LLM_MODEL', 'gemini-3.6-flash')}`,
  `LLM_FALLBACK_MODEL=${keep('LLM_FALLBACK_MODEL', 'gemini-3.5-flash-lite')}`,
  `SUPABASE_URL=${url}`,
  `SUPABASE_SERVICE_ROLE_KEY=${secretKey}`,
  'API_INTERNAL_URL=http://127.0.0.1:4000',
  `INTERNAL_TOKEN=${token}`,
  `LEGACY_FEATURES=${keep('LEGACY_FEATURES', 'false')}`,
]);
write(dir.web, [
  'VITE_API_URL=http://localhost:4000',
  `VITE_SUPABASE_URL=${url}`,
  `VITE_SUPABASE_ANON_KEY=${publicKey}`,
  `VITE_DEMO_PASSWORD=${demo}`,
  `VITE_LEGACY_FEATURES=${keep('LEGACY_FEATURES', 'false')}`,
]);

if (!process.argv.includes('--env')) {
  const ok = (cmd, args) =>
    spawnSync(
      cmd,
      [...args, '-c', 'import sys; sys.exit(0 if (3, 12) <= sys.version_info[:2] else 1)'],
      { stdio: 'ignore' },
    ).status === 0;
  const candidates = win
    ? [
        ['py', ['-3.14']],
        ['py', ['-3.13']],
        ['py', ['-3.12']],
        ['py', ['-3']],
        ['python', []],
      ]
    : [
        ['python3.14', []],
        ['python3.13', []],
        ['python3.12', []],
        ['python3', []],
        ['python', []],
      ];
  const py = candidates.find(([c, a]) => ok(c, a));
  if (!py)
    stop(
      'Python 3.12 atau lebih baru belum terpasang. Pasang dari python.org (centang "Add to PATH").',
    );
  for (const [folder, name] of [
    [dir.api, 'API'],
    [dir.web, 'tampilan'],
  ])
    run(
      'npx',
      ['--yes', 'pnpm@10', 'install', '--frozen-lockfile'],
      folder,
      `Memasang dependensi ${name}`,
    );
  if (!existsSync(python))
    run(py[0], [...py[1], '-m', 'venv', '.venv'], dir.ai, 'Membuat lingkungan Python');
  run(
    python,
    [
      '-m',
      'pip',
      'install',
      '-q',
      '--disable-pip-version-check',
      '-r',
      'requirements.txt',
      'tzdata',
    ],
    dir.ai,
    'Memasang dependensi AI',
  );
}

console.log(`
Selesai.${llmKey ? '' : ' Mode agent: SIMULASI (tanpa AI). Jalankan skrip ini lagi bila sudah punya API key Gemini.'}
Berikutnya:
  1. Siapkan database di SQL Editor Supabase, sekali saja:
     - proyek baru dan kosong   : supabase/semua-migrasi.sql
     - proyek lama              : hanya migrasi yang belum pernah dijalankan (lihat PETUNJUK.md langkah 2)
  2. node scripts/isi-demo.mjs     mengisi data contoh
  3. node scripts/jalankan.mjs     lalu buka http://localhost:5173
Kata sandi akun demo: ${demo}`);
