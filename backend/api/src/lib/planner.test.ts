import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computePlan,
  nextProductionDay,
  PlanError,
  splitEvenly,
  type DayRow,
  type PlanOrder,
  type PlanRequest,
} from './planner.js';

// 4 Jan 2027 = Senin. Toko tutup hari Minggu.
const TODAY = '2027-01-09'; // Sabtu
const A = 'a';
const B = 'b';
const products = [A, B].map((id) => ({
  id,
  name: id === A ? 'Arem Ayam' : 'Arem Tuna',
  category: 'Arem-arem',
  unit: 'buah',
  cost: 4000,
  stock: 0,
}));
const row = (day: string, product_id: string, over: Partial<DayRow> = {}): DayRow => ({
  day,
  product_id,
  produced: 20,
  sold: 10,
  sold_big: 0,
  sold_order: 0,
  kept: 2,
  wasted: 1,
  difference: 0,
  closed: true,
  ...over,
});
const week = ['04', '05', '06', '07', '08', '09'].map((d) => `2027-01-${d}`);
const base = week.flatMap((d) => [row(d, A), row(d, B)]);
const order = (qty: number, over: Partial<PlanOrder> = {}): PlanOrder => ({
  id: 'o1',
  title: 'Snack Box',
  customer_name: 'Bu Uji',
  due_date: '2027-01-11',
  due_time: null,
  box_count: null,
  items: [{ product_id: A, qty }],
  ...over,
});
const plan = (
  o: {
    rows?: DayRow[];
    orders?: PlanOrder[];
    request?: PlanRequest;
    target?: string;
    lastClosing?: string | null;
  } = {},
) =>
  computePlan({
    today: TODAY,
    target: o.target ?? '2027-01-11',
    closedWeekdays: [0],
    products: products.map((p) => ({ ...p, stock: 2 })),
    rows: o.rows ?? base,
    lastClosing: o.lastClosing === undefined ? TODAY : o.lastClosing,
    orders: o.orders ?? [],
    request: o.request,
  });
const qty = (p: ReturnType<typeof plan>, id = A) =>
  p.items.find((i) => i.product_id === id)!.suggested_qty;

test('saran = eceran - sisa, pesanan ditambahkan utuh', () => {
  assert.equal(qty(plan()), 8);
  assert.equal(qty(plan({ orders: [order(30)] })), 38);
});
test('sisa lebih banyak dari eceran tidak mengurangi pesanan', () => {
  const rows = base.map((r) => (r.day === TODAY ? { ...r, kept: 15 } : r));
  const p = computePlan({
    today: TODAY,
    target: '2027-01-11',
    closedWeekdays: [0],
    rows,
    lastClosing: TODAY,
    products: products.map((x) => ({ ...x, stock: 15 })),
    orders: [order(30)],
  });
  assert.equal(qty(p), 30);
});
test('sisa yang menunggu lebih dari semalam diberi peringatan', () => {
  const warned = (p: ReturnType<typeof plan>) => p.warnings.some((w) => w.includes('layak jual'));
  assert.ok(warned(plan())); // tutup Sabtu, produksi Senin
  assert.ok(!warned(plan({ request: { use_leftover: false } })));
  assert.ok(!warned(plan({ target: '2027-01-10', lastClosing: TODAY })));
});
test('hari habis hanya menaikkan perkiraan', () => {
  const sold = (n: number) =>
    base.map((r) =>
      r.day === '2027-01-06' && r.product_id === A ? { ...r, sold: n, kept: 0, wasted: 0 } : r,
    );
  assert.equal(qty(plan({ rows: sold(3) })), 8);
  assert.equal(qty(plan({ rows: sold(22) })), 10); // (10*5 + 22) / 6 = 12
});
test('peringatan habis menyebut jumlah hari yang benar-benar diperiksa', () => {
  const few = ['2027-01-07', '2027-01-08', '2027-01-09'];
  const rows = base
    .filter((r) => few.includes(r.day))
    .map((r) =>
      r.product_id === A && r.day !== '2027-01-09' ? { ...r, kept: 0, wasted: 0, sold: 3 } : r,
    );
  const p = plan({ rows });
  assert.equal(p.items[0].basis.days_seen, 3);
  assert.ok(p.warnings.some((w) => w.includes('1 produk sering habis: Arem Ayam.')));
});
test('hari produk tidak dibuat bukan berarti tidak laku', () => {
  const rows = base.map((r) =>
    ['2027-01-06', '2027-01-07'].includes(r.day) && r.product_id === A
      ? { ...r, produced: 0, sold: 0, kept: 0, wasted: 0 }
      : r.day === '2027-01-05'
        ? { ...r, kept: 0 }
        : r,
  );
  assert.equal(qty(plan({ rows })), 8);
});
test('hari ini yang belum ditutup tidak masuk rata-rata, dan sisa tidak dipercaya', () => {
  const rows = base.map((r) =>
    r.day === TODAY ? { ...r, sold: 1, closed: false, kept: null, wasted: null } : r,
  );
  const p = plan({ rows, lastClosing: '2027-01-08' });
  assert.equal(qty(p), 10);
  assert.ok(p.warnings.some((w) => w.includes('belum diisi')));
});
test('penjualan pesanan khusus tidak dihitung sebagai eceran', () => {
  assert.equal(qty(plan({ rows: base.map((r) => ({ ...r, sold_order: 40 })) })), 8);
});
test('batas total dan modal tidak pernah memotong pesanan', () => {
  const p = plan({ orders: [order(30)], request: { max_total: 35 } });
  assert.equal(p.total, 35);
  assert.ok(qty(p) >= 30);
  assert.ok(plan({ request: { max_cost: 41_000 } }).total_cost <= 41_000);
  assert.throws(() => plan({ orders: [order(30)], request: { max_total: 20 } }), PlanError);
});
test('jangan dibuat tetap menyisakan pesanan, dengan peringatan', () => {
  const ex: PlanRequest = { constraints: [{ product_id: A, action: 'exclude' }] };
  assert.equal(qty(plan({ request: ex })), 0);
  const p = plan({ request: ex, orders: [order(12)] });
  assert.equal(qty(p), 12);
  assert.ok(p.warnings.some((w) => w.includes('sudah dipesan')));
});
test('pesanan yang sama tidak terhitung dobel', () => {
  const extra = {
    label: 'Snack Box 15 box',
    box_count: 15,
    pieces_per_box: 2,
    product_ids: [A, B],
  };
  const orders = [order(30, { box_count: 15 })];
  assert.throws(() => plan({ orders, request: { extra_orders: [extra] } }), /dobel/);
  const p = plan({ orders, request: { extra_orders: [{ ...extra, not_duplicate: true }] } });
  assert.equal(qty(p), 8 + 30 + 15);
});
test('hari tutup hanya membuat pesanan; tanggal lewat dan produk asing ditolak', () => {
  const p = plan({ target: '2027-01-10', orders: [order(25, { due_date: '2027-01-10' })] });
  assert.deepEqual([qty(p, A), qty(p, B)], [25, 0]);
  assert.throws(() => plan({ target: '2027-01-08' }), PlanError);
  assert.throws(
    () => plan({ request: { constraints: [{ product_id: 'x', action: 'exclude' }] } }),
    PlanError,
  );
});
test('tanpa riwayat: saran 0 dengan peringatan, bukan angka karangan', () => {
  const p = plan({ rows: [], lastClosing: null });
  assert.equal(p.total, 0);
  assert.ok(p.warnings.some((w) => w.includes('terlalu sedikit')));
});
test('hari produksi berikutnya melewati Minggu kecuali ada pesanan', () => {
  assert.equal(nextProductionDay(TODAY, [0], []), '2027-01-11');
  assert.equal(nextProductionDay(TODAY, [0], ['2027-01-10']), '2027-01-10');
  assert.deepEqual(splitEvenly(44, 3), [15, 15, 14]);
});
