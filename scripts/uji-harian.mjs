// Uji satu hari penuh lewat API sungguhan: order, produksi, pesanan, tutup hari, rencana, persetujuan, hak akses.
// HANYA untuk Supabase lokal (127.0.0.1), karena skrip ini mengubah data. Urutan:
//   node scripts/isi-demo.mjs --ya && node scripts/jalankan.mjs   (terminal lain)   lalu   node scripts/uji-harian.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { dir, readEnv, stop } from './umum.mjs';

const env = { ...readEnv(path.join(dir.web, '.env')), ...readEnv(path.join(dir.api, '.env')) };
const SB = env.SUPABASE_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(SB))
  stop('Uji ini hanya boleh dijalankan pada Supabase lokal.');
const API = 'http://127.0.0.1:4000';
const BIZ = '5a1d0000-0000-4000-8000-000000000027';

let passed = 0;
const failed = [];
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok    ${name}`);
  } catch (e) {
    failed.push(name);
    console.log(
      `  GAGAL ${name}\n        ${String(e.message).split('\n').slice(0, 6).join('\n        ')}`,
    );
  }
}
async function login(email) {
  const r = await fetch(`${SB}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: env.VITE_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: env.DEMO_PASSWORD }),
  });
  const token = (await r.json()).access_token;
  assert.ok(token, `login ${email} gagal`);
  const call = async (method, url, body) => {
    const res = await fetch(`${API}/api${url}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { ...(await res.json().catch(() => ({}))), status: res.status };
  };
  return {
    token,
    get: (u) => call('GET', u),
    post: (u, b = {}) => call('POST', u, b),
    put: (u, b) => call('PUT', u, b),
    patch: (u, b) => call('PATCH', u, b),
  };
}
// Akses langsung dengan kunci rahasia: hanya untuk menyiapkan keadaan (mis. memajukan batas waktu)
const db = async (method, q, body) => {
  const r = await fetch(`${SB}/rest/v1/${q}`, {
    method,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body && JSON.stringify(body),
  });
  return r.json();
};

const owner = await login('pemilik.demo@example.com');
const dimas = await login('dimas.demo@example.com');
const rani = await login('rani.demo@example.com');
const products = (await owner.get('/products')).data;
const P = (n) => products.find((p) => p.name.includes(n));
const stock = async (n) =>
  (await owner.get('/products')).data.find((p) => p.name.includes(n)).stock;
const sale = (items, over = {}) => ({
  channel: 'offline',
  payment_method: 'cash',
  cash_received: 100000,
  customer_name: null,
  expected_total: items.reduce((s, [n, q]) => s + P(n).price * q, 0),
  client_request_id: randomUUID(),
  items: items.map(([n, q]) => ({ product_id: P(n).id, qty: q })),
  ...over,
});
const waitRun = async (id, until) => {
  for (let i = 0; i < 60; i++) {
    const r = await owner.get(`/agent/runs/${id}`);
    if (until.includes(r.data.status)) return r.data;
    await new Promise((d) => setTimeout(d, 250));
  }
  throw new Error('agent tidak selesai');
};

console.log('\nKasir');
let saleId;
await check('produksi pagi dicatat karyawan; dikirim ulang tidak dobel', async () => {
  const before = await stock('Ayam Gurih');
  const body = {
    client_request_id: randomUUID(),
    items: [
      { product_id: P('Ayam Gurih').id, qty: 20 },
      { product_id: P('Lemper').id, qty: 10 },
    ],
  };
  assert.equal((await dimas.post('/production/entries', body)).status, 201);
  assert.equal((await dimas.post('/production/entries', body)).status, 201);
  assert.equal(await stock('Ayam Gurih'), before + 20);
  const logs = await db(
    'GET',
    `audit_logs?business_id=eq.${BIZ}&action=eq.production.record&order=created_at.desc&limit=5&select=created_at`,
  );
  const recent = logs.filter((l) => Date.now() - Date.parse(l.created_at) < 10_000);
  assert.equal(recent.length, 1, 'kiriman ulang tidak boleh dicatat dua kali di log');
});
await check('order tunai tersimpan, stok berkurang, harga dari server', async () => {
  const before = await stock('Ayam Gurih');
  const r = await dimas.post(
    '/sales',
    sale([
      ['Ayam Gurih', 2],
      ['Es Teh', 1],
    ]),
  );
  assert.equal(r.status, 201, r.error);
  assert.equal(Number(r.data.total), 24000);
  saleId = r.data.id;
  assert.equal(await stock('Ayam Gurih'), before - 2);
});
await check('tombol simpan ditekan dua kali bersamaan = satu order', async () => {
  const before = await stock('Ayam Gurih');
  const body = sale([['Ayam Gurih', 1]]);
  const [a, b] = await Promise.all([dimas.post('/sales', body), dimas.post('/sales', body)]);
  assert.equal(a.data.id, b.data.id);
  assert.equal(await stock('Ayam Gurih'), before - 1);
});
await check('harga berubah / uang kurang / kirim total palsu ditolak', async () => {
  const before = await stock('Ayam Gurih');
  assert.match(
    (await dimas.post('/sales', sale([['Ayam Gurih', 1]], { expected_total: 1 }))).error,
    /Harga berubah/,
  );
  assert.match(
    (await dimas.post('/sales', sale([['Ayam Gurih', 1]], { cash_received: 500 }))).error,
    /kurang/,
  );
  assert.equal(
    (await dimas.post('/sales', { ...sale([['Ayam Gurih', 1]]), total: 1 })).status,
    400,
  );
  assert.equal(await stock('Ayam Gurih'), before);
});
await check('order tetap diterima saat stok tercatat kurang, dan ditandai', async () => {
  const qty = Math.max(0, await stock('Kreni')) + 2;
  const r = await rani.post(
    '/sales',
    sale([['Kreni', qty]], { payment_method: 'qris', cash_received: null }),
  );
  assert.equal(r.status, 201, r.error);
  assert.equal(r.data.stock_warning, true);
  assert.equal(await stock('Kreni'), -2);
  await rani.post(`/sales/${r.data.id}/void`, { reason: 'uji stok kurang' });
});
await check('dua kasir menjual bersamaan: stok tetap tepat', async () => {
  const before = await stock('Ayam Gurih');
  const rs = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      (i % 2 ? dimas : rani).post(
        '/sales',
        sale([
          ['Ayam Gurih', 1],
          ['Air Mineral', 1],
        ]),
      ),
    ),
  );
  assert.ok(rs.every((r) => r.status === 201));
  assert.equal(await stock('Ayam Gurih'), before - 8);
});
await check('karyawan tidak bisa membatalkan order orang lain; alasan wajib', async () => {
  assert.match(
    (await rani.post(`/sales/${saleId}/void`, { reason: 'coba batal' })).error,
    /Hanya pemilik/,
  );
  assert.equal((await dimas.post(`/sales/${saleId}/void`, { reason: '' })).status, 400);
});
await check('pembatalan mengembalikan stok dan hanya sekali', async () => {
  const before = await stock('Ayam Gurih');
  const day = (await owner.get('/sales/today')).data;
  assert.equal((await dimas.post(`/sales/${saleId}/void`, { reason: 'salah input' })).status, 200);
  assert.match(
    (await dimas.post(`/sales/${saleId}/void`, { reason: 'salah input' })).error,
    /sudah dibatalkan/,
  );
  assert.equal(await stock('Ayam Gurih'), before + 2);
  const after = (await owner.get('/sales/today')).data;
  assert.equal(after.received.cash, day.received.cash - 24000);
  assert.equal(after.voided, day.voided + 1);
});
await check('order kemarin tidak bisa dibatalkan', async () => {
  const [old] = await db('GET', `sales?business_id=eq.${BIZ}&order=created_at&limit=1`);
  assert.match(
    (await owner.post(`/sales/${old.id}/void`, { reason: 'uji lama' })).error,
    /hari yang sama/,
  );
});
await check('stok produk harian tidak bisa diubah lewat mutasi stok', async () => {
  const r = await owner.post('/stock-movements', {
    product_id: P('Ayam Gurih').id,
    type: 'in',
    qty: 5,
  });
  assert.match(r.error, /Produksi & Sisa/);
});

console.log('\nPesanan khusus');
const today = (await owner.get('/production/today')).data;
const next = today.next.date;
let orderToday;
const order = (due, over = {}) => ({
  customer_name: 'Bu Uji',
  title: 'Snack Box isi 2',
  due_date: due,
  due_time: '10:00',
  box_count: 10,
  total_price: 150000,
  deposit: 50000,
  note: null,
  items: [
    { product_id: P('Arem Mie').id, qty: 10 },
    { product_id: P('Risoles').id, qty: 10 },
  ],
  client_request_id: randomUUID(),
  ...over,
});
await check('pesanan dicatat; uang muka > total, tanggal lewat ditolak', async () => {
  const body = order(today.date);
  const r = await dimas.post('/orders', body);
  assert.equal(r.status, 201, r.error);
  orderToday = r.data.id;
  assert.equal((await dimas.post('/orders', body)).data.id, orderToday);
  assert.equal((await dimas.post('/orders', order(today.date, { deposit: 200000 }))).status, 400);
  assert.match((await dimas.post('/orders', order('2026-01-05'))).error, /sudah lewat/);
});
await check('stok yang sudah dipesan terlihat di papan produksi', async () => {
  const t = (await dimas.get('/production/today')).data;
  assert.ok(t.products.find((p) => p.name === 'Arem Mie').reserved >= 10);
});
await check('penyerahan masuk penjualan; uang muka tidak dihitung dua kali', async () => {
  const before = (await owner.get('/sales/today')).data;
  const mie = await stock('Arem Mie');
  const r = await dimas.post(`/orders/${orderToday}/complete`, { payment_method: 'cash' });
  assert.equal(r.status, 200, r.error);
  assert.match(
    (await dimas.post(`/orders/${orderToday}/complete`, { payment_method: 'cash' })).error,
    /sudah selesai/,
  );
  const after = (await owner.get('/sales/today')).data;
  assert.equal(after.total - before.total, 150000);
  assert.equal(after.received.cash - before.received.cash, 100000);
  assert.equal(await stock('Arem Mie'), mie - 10);
  const items = await db('GET', `sale_items?select=price,qty,sale_id&sale_id=eq.${r.data.sale_id}`);
  assert.ok(Math.abs(items.reduce((s, i) => s + i.price * i.qty, 0) - 150000) < 1);
});
await check('pesanan untuk tanggal lain tidak bisa diserahkan hari ini', async () => {
  const o = (await owner.get('/orders')).data.find((x) => x.due_date > today.date);
  assert.match(
    (await dimas.post(`/orders/${o.id}/complete`, { payment_method: 'cash' })).error,
    /Ubah tanggalnya/,
  );
});

console.log('\nProduk');
await check('mengubah produk tidak mengubah kolom lain', async () => {
  const p = P('Es Teh');
  assert.equal(p.unit, 'gelas');
  const r = await owner.patch(`/products/${p.id}`, { min_stock: p.min_stock });
  assert.equal(r.status, 200, r.error);
  const now = (await owner.get('/products')).data.find((x) => x.id === p.id);
  assert.equal(now.unit, 'gelas');
  assert.equal(now.price, p.price);
});
await check('produk yang masih dipesan tidak bisa dinonaktifkan', async () => {
  const o = (await owner.get('/orders')).data.find((x) => x.due_date > today.date);
  const r = await owner.patch(`/products/${o.items[0].product_id}`, { is_active: false });
  assert.equal(r.status, 409, JSON.stringify(r));
});
await check('pemilik bisa menetapkan rencana untuk hari ini', async () => {
  const items = today.products.map((p) => ({ product_id: p.id, qty: 21 }));
  const r = await owner.post('/production/plans', { target_date: today.date, items });
  assert.equal(r.status, 201, r.error);
  const row = (await dimas.get('/production/today')).data.products.find((p) =>
    p.name.includes('Ayam Gurih'),
  );
  assert.equal(row.plan_qty, 21);
});

console.log('\nTutup hari');
const closeItems = async (fn) =>
  (await owner.get('/production/today')).data.products.map((p) => ({ product_id: p.id, ...fn(p) }));
await check('karyawan belum tutup hari: saran memberi peringatan', async () => {
  const s = (await owner.get('/production/suggestion')).data;
  assert.ok(
    s.warnings.some((w) => w.includes('belum diisi')),
    JSON.stringify(s.warnings),
  );
});
await check('produk yang belum diisi membuat tutup hari ditolak', async () => {
  const items = (await closeItems((p) => ({ kept: Math.max(0, p.stock), wasted: 0 }))).slice(1);
  assert.match(
    (await dimas.post('/production/closings', { date: today.date, items })).error,
    /belum diisi/,
  );
});
await check('tutup hari mencatat selisih; stok = sisa layak jual', async () => {
  const items = await closeItems((p) =>
    p.name.includes('Ayam Gurih')
      ? { kept: 4, wasted: 1 }
      : { kept: 0, wasted: Math.max(0, p.stock) },
  );
  const s = await stock('Ayam Gurih');
  const r = await dimas.post('/production/closings', { date: today.date, items });
  assert.equal(r.status, 201, r.error);
  assert.equal(r.data.differences.find((d) => d.name.includes('Ayam Gurih'))?.qty ?? 0, 5 - s);
  assert.equal(await stock('Ayam Gurih'), 4);
});
await check(
  'sesudah tutup: produksi dan pembatalan ditolak, buka kembali memulihkan stok',
  async () => {
    assert.match(
      (
        await dimas.post('/production/entries', {
          client_request_id: randomUUID(),
          items: [{ product_id: P('Lemper').id, qty: 1 }],
        })
      ).error,
      /sudah ditutup/,
    );
    const hist = (await owner.get('/production/history?days=1')).data.find((r) =>
      r.name.includes('Ayam Gurih'),
    );
    assert.equal((await dimas.post(`/production/closings/${today.date}/reopen`)).status, 200);
    assert.equal(await stock('Ayam Gurih'), 5 - hist.difference);
    const items = await closeItems((p) =>
      p.name.includes('Ayam Gurih')
        ? { kept: 4, wasted: 1 }
        : { kept: 0, wasted: Math.max(0, p.stock) },
    );
    assert.equal(
      (await dimas.post('/production/closings', { date: today.date, items })).status,
      201,
    );
  },
);

console.log('\nRencana produksi & persetujuan');
await check('saran = pesanan + max(0, eceran - sisa) untuk setiap produk', async () => {
  const s = (await owner.get('/production/suggestion')).data;
  for (const i of s.items)
    assert.equal(
      i.suggested_qty,
      i.order_qty + Math.max(0, i.forecast_qty - i.leftover_qty),
      i.name,
    );
  assert.equal(s.items.find((i) => i.name.includes('Ayam Gurih')).leftover_qty, 4);
  assert.ok(
    s.items.some((i) => i.order_qty >= 30),
    'pesanan 30 box ikut dihitung',
  );
  assert.ok(!s.warnings.some((w) => w.includes('belum diisi')));
});
await check(
  'karyawan tidak bisa: instruksi agent, menyetujui, menetapkan rencana, pengaturan',
  async () => {
    assert.equal(
      (await dimas.post('/agent/runs', { instruction: 'Siapkan produksi besok' })).status,
      403,
    );
    assert.equal((await dimas.post(`/approvals/${randomUUID()}/approve`)).status, 403);
    assert.equal((await dimas.get('/production/suggestion')).status, 403);
    assert.equal(
      (await dimas.post('/production/plans', { target_date: next, items: [] })).status,
      403,
    );
    assert.equal(
      (await dimas.patch('/settings', { closed_weekdays: [0], plan_deadline: '05:00' })).status,
      403,
    );
  },
);
let run, pending;
const startRun = async (instruction) => {
  const r = await owner.post('/agent/runs', { instruction });
  assert.ok(r.run_id, JSON.stringify(r));
  return waitRun(r.run_id, ['awaiting_approval', 'failed', 'completed']);
};
const plans = () =>
  db(
    'GET',
    `production_plans?business_id=eq.${BIZ}&target_date=eq.${next}&select=*,items:production_plan_items(*)&order=created_at`,
  );
await check(
  'agent menyusun lalu BERHENTI menunggu pemilik; belum ada rencana berlaku',
  async () => {
    run = await startRun('Siapkan rencana produksi untuk besok');
    assert.equal(run.status, 'awaiting_approval', run.error);
    pending = (await owner.get('/approvals?status=pending')).data.find(
      (a) => a.run_id === run.id || a.action_type === 'approve_production_plan',
    );
    assert.ok(pending.expires_at);
    const p = await plans();
    assert.deepEqual(
      p.map((x) => x.status),
      ['pending_approval'],
    );
  },
);
await check('pesanan baru sesudah rencana disusun memberi tanda', async () => {
  assert.equal((await owner.get('/approvals?status=pending')).data[0].orders_changed, false);
  await dimas.post('/orders', order(next, { customer_name: 'Pesanan Susulan' }));
  assert.equal((await owner.get('/approvals?status=pending')).data[0].orders_changed, true);
});
await check('ditolak dengan alasan: agent menyusun ulang dengan batas itu', async () => {
  const r = await owner.post(`/approvals/${pending.id}/reject`, { note: 'maksimal 130 buah' });
  assert.equal(r.status, 200, r.error);
  await new Promise((d) => setTimeout(d, 400));
  run = await waitRun(run.id, ['awaiting_approval', 'failed', 'completed']);
  assert.equal(run.status, 'awaiting_approval', run.error ?? run.summary);
  pending = (await owner.get('/approvals?status=pending')).data[0];
  assert.ok(pending.payload.total <= 130, pending.payload.total);
  for (const i of pending.payload.items)
    assert.ok(i.suggested_qty >= i.order_qty, 'pesanan pelanggan tidak dikurangi');
  assert.equal(pending.orders_changed, false);
});
await check('koreksi produk di luar rencana ditolak tanpa mengklaim permintaan', async () => {
  assert.equal(
    (
      await owner.post(`/approvals/${pending.id}/approve`, {
        items: [{ product_id: P('Es Teh').id, qty: 5 }],
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await owner.post(`/approvals/${pending.id}/approve`, {
        items: [{ product_id: P('Arem Mie').id, qty: -1 }],
      })
    ).status,
    400,
  );
  assert.equal((await owner.get('/approvals?status=pending')).data.length, 1);
});
await check('disetujui dengan koreksi, dua klik bersamaan = satu persetujuan', async () => {
  const body = { items: [{ product_id: P('Ayam Gurih').id, qty: 33 }] };
  const rs = await Promise.all([
    owner.post(`/approvals/${pending.id}/approve`, body),
    owner.post(`/approvals/${pending.id}/approve`, body),
  ]);
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409]);
  const p = (await plans()).filter((x) => x.status === 'approved');
  assert.equal(p.length, 1);
  assert.equal(p[0].items.find((i) => i.product_id === P('Ayam Gurih').id).final_qty, 33);
  assert.ok(p[0].items.every((i) => i.final_qty !== null));
  run = await waitRun(run.id, ['completed', 'failed']);
  assert.equal(run.status, 'completed', run.error);
  const t = (await dimas.get('/production/today')).data;
  assert.equal(
    t.next.approved.items.find((i) => i.product_id === P('Ayam Gurih').id).final_qty,
    33,
  );
});
await check('instruksi laporan menghasilkan laporan, bukan rencana', async () => {
  const before = (await plans()).length;
  const r = await startRun('Buatkan laporan penjualan mingguan');
  assert.equal(r.status, 'completed', r.error);
  assert.equal((await plans()).length, before);
  assert.ok((await owner.get('/reports')).data.some((x) => x.run_id === r.id));
});
await check('layanan agent mati di tengah jalan: agent tidak terkunci selamanya', async () => {
  const [run] = await db('POST', 'agent_runs', {
    business_id: BIZ,
    user_id: (await owner.get('/me')).user.id,
    instruction: 'uji run yang berhenti',
    status: 'running',
    updated_at: new Date(Date.now() - 6 * 60_000).toISOString(),
  });
  const { data } = await owner.get('/agent/runs');
  assert.equal(data.find((r) => r.id === run.id).status, 'failed');
});
await check('lewat batas waktu: kedaluwarsa, tidak pernah disetujui otomatis', async () => {
  const r = await startRun('Siapkan rencana produksi untuk besok lagi');
  const a = (await owner.get('/approvals?status=pending')).data[0];
  await db('PATCH', `pending_actions?id=eq.${a.id}`, {
    expires_at: new Date(Date.now() - 1000).toISOString(),
  });
  const res = await owner.post(`/approvals/${a.id}/approve`);
  assert.equal(res.status, 409, JSON.stringify(res));
  assert.equal((await owner.get(`/agent/runs/${r.id}`)).data.status, 'cancelled');
  assert.equal((await plans()).filter((x) => x.status === 'approved').length, 1);
});
await check(
  'rencana manual pemilik menggantikan rencana lama; hanya satu yang berlaku',
  async () => {
    await startRun('Siapkan rencana produksi untuk besok sekali lagi');
    const s = (await owner.get(`/production/suggestion?target=${next}`)).data;
    const r = await owner.post('/production/plans', {
      target_date: next,
      items: s.items.map((i) => ({ product_id: i.product_id, qty: 12 })),
    });
    assert.equal(r.status, 201, r.error);
    const p = await plans();
    assert.equal(p.filter((x) => x.status === 'approved').length, 1);
    assert.equal(p.filter((x) => x.status === 'pending_approval').length, 0);
    assert.equal((await owner.get('/approvals?status=pending')).data.length, 0);
  },
);

console.log('\nKeamanan');
await check('tanpa login ditolak; rute internal menolak tanpa token', async () => {
  for (const u of [
    '/api/sales',
    '/api/orders',
    '/api/production/today',
    '/api/approvals',
    '/api/settings',
  ])
    assert.equal((await fetch(API + u)).status, 401, u);
  assert.equal((await fetch(`${API}/internal/production-context`)).status, 401);
  assert.equal(
    (
      await fetch(`${API}/internal/production-context`, {
        headers: { 'X-Internal-Token': 'x'.repeat(64), 'X-Business-Id': BIZ },
      })
    ).status,
    401,
  );
  assert.equal(
    (await fetch('http://127.0.0.1:8000/agent/runs', { method: 'POST', body: '{}' })).status,
    401,
  );
});
await check('fitur lama tidak punya rute', async () => {
  for (const u of ['/customers', '/suppliers', '/purchase-orders'])
    assert.equal((await owner.get(u)).status, 404, u);
});
const TABLES = [
  'sales',
  'sale_items',
  'products',
  'special_orders',
  'special_order_items',
  'production_entries',
  'daily_closings',
  'daily_closing_items',
  'production_plans',
  'production_plan_items',
  'pending_actions',
  'businesses',
];
const direct = (key, method, q, body) =>
  fetch(`${SB}/rest/v1/${q}`, {
    method,
    headers: {
      apikey: env.VITE_SUPABASE_ANON_KEY,
      ...(key && { Authorization: `Bearer ${key}` }),
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body && JSON.stringify(body),
  });
await check('kunci publik tanpa login tidak bisa membaca tabel apa pun', async () => {
  for (const t of TABLES) {
    const r = await direct(null, 'GET', `${t}?limit=1`);
    const b = await r.json();
    assert.ok(r.status >= 400 || b.length === 0, `${t} terbaca`);
  }
});
await check(
  'pengguna login tidak bisa menulis langsung ke database atau memanggil fungsi tulis',
  async () => {
    for (const t of TABLES) {
      const r = await direct(dimas.token, 'PATCH', `${t}?business_id=eq.${BIZ}`, {
        business_id: BIZ,
      });
      assert.ok(r.status >= 400, `${t} bisa ditulis (${r.status})`);
    }
    const rpc = [
      [
        'approve_production_plan',
        { p_business_id: BIZ, p_user_id: randomUUID(), p_plan_id: randomUUID(), p_final: {} },
      ],
      [
        'save_production_plan',
        {
          p_business_id: BIZ,
          p_user_id: randomUUID(),
          p_run_id: null,
          p_target_date: next,
          p_status: 'approved',
          p_note: null,
          p_context: {},
          p_items: [],
        },
      ],
      [
        'void_sale',
        {
          p_business_id: BIZ,
          p_user_id: randomUUID(),
          p_is_owner: true,
          p_sale_id: randomUUID(),
          p_reason: 'coba tembus',
        },
      ],
      ['expire_pending_actions', { p_business_id: BIZ }],
      ['lock_business_day', { p_business_id: BIZ }],
      ['replace_pending_plans', { p_business_id: BIZ, p_run_id: null, p_target_date: next }],
      ['production_daily', { p_business_id: BIZ, p_from: next, p_to: next }],
      [
        'create_sale',
        {
          p_business_id: BIZ,
          p_user_id: randomUUID(),
          p_channel: 'offline',
          p_items: [],
          p_payment_method: 'cash',
        },
      ],
    ];
    for (const [f, args] of rpc) {
      const r = await direct(dimas.token, 'POST', `rpc/${f}`, args);
      const b = await r.json();
      assert.equal(b.code, '42501', `${f}: ${r.status} ${JSON.stringify(b)}`);
    }
  },
);
await check('pengguna usaha lain tidak melihat apa pun', async () => {
  const email = `lain-${Date.now()}@example.com`;
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: env.DEMO_PASSWORD, email_confirm: true }),
  });
  const other = await login(email);
  assert.ok((await other.get('/sales')).status >= 400);
  for (const t of TABLES) {
    const b = await (await direct(other.token, 'GET', `${t}?limit=1`)).json();
    assert.ok(!Array.isArray(b) || b.length === 0, `${t} terbaca usaha lain`);
  }
});

console.log(`\n${passed} lolos, ${failed.length} gagal`);
process.exit(failed.length ? 1 : 0);
