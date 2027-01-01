/**
 * Perhitungan saran produksi harian. Fungsi murni (tanpa database) agar bisa diuji dan dijelaskan.
 *
 *   saran = pesanan khusus + max(0, perkiraan eceran − sisa yang masih layak jual)
 *
 * - Perkiraan eceran = rata-rata penjualan biasa pada maksimal 6 hari buka terakhir per produk.
 * - Hari tutup tidak dihitung. Hari saat produk tidak dibuat juga tidak dihitung.
 * - Hari saat produk habis adalah batas bawah permintaan: hanya dipakai bila menaikkan rata-rata.
 * - Penjualan dari pesanan khusus tidak masuk rata-rata, karena pesanan dihitung terpisah.
 * - Sisa kemarin hanya mengurangi kebutuhan eceran, tidak dipakai untuk isi pesanan pelanggan.
 * LLM tidak menghitung apa pun di sini: agent hanya menerjemahkan kalimat pemilik menjadi `PlanRequest`.
 */
import { addDays, daysBetween, dayText, weekday } from './dates.js';

export const WINDOW_DAYS = 6;
export const MIN_DAYS = 3;
const MAX_QTY = 5000;

export class PlanError extends Error {}

export interface PlanProduct {
  id: string;
  name: string;
  category: string;
  unit: string;
  cost: number;
  stock: number;
}

/** Satu baris fungsi SQL production_daily. */
export interface DayRow {
  day: string;
  product_id: string;
  produced: number;
  sold: number;
  sold_big: number;
  sold_order: number;
  kept: number | null;
  wasted: number | null;
  difference: number | null;
  closed: boolean;
}

export interface PlanOrder {
  id: string;
  title: string;
  customer_name: string;
  due_date: string;
  due_time: string | null;
  box_count: number | null;
  items: { product_id: string; qty: number }[];
}

export interface PlanRequest {
  /** Pesanan yang disebut pemilik dalam instruksi tetapi belum dicatat di menu Pesanan. */
  extra_orders?: {
    label: string;
    box_count?: number;
    pieces_per_box?: number;
    total_pieces?: number;
    product_ids: string[];
    not_duplicate?: boolean;
  }[];
  constraints?: {
    product_id: string;
    action: 'exclude' | 'min' | 'max' | 'set';
    qty?: number;
    reason?: string;
  }[];
  max_total?: number;
  max_cost?: number;
  use_leftover?: boolean;
}

export interface PlanItem {
  product_id: string;
  name: string;
  category: string;
  unit: string;
  unit_cost: number;
  forecast_qty: number;
  order_qty: number;
  leftover_qty: number;
  suggested_qty: number;
  basis: {
    /** Hari yang masuk rata-rata. */
    days_used: number;
    /** Hari buka yang diperiksa, termasuk hari habis yang tidak masuk rata-rata. */
    days_seen: number;
    min_sold: number | null;
    max_sold: number | null;
    soldout_days: number;
    big_days: string[];
    adjustments: string[];
  };
}

export interface PlanResult {
  target_date: string;
  target_text: string;
  items: PlanItem[];
  total: number;
  total_cost: number;
  orders: { title: string; customer_name: string; due_time: string | null; pieces: number }[];
  extra_orders: { label: string; pieces: number }[];
  warnings: string[];
}

/**
 * Hari produksi berikutnya setelah `from`: hari buka berikutnya, atau lebih awal bila ada pesanan
 * yang harus diambil pada hari tutup.
 */
export function nextProductionDay(from: string, closed: number[], orderDates: string[]): string {
  for (let i = 1; i <= 14; i++) {
    const d = addDays(from, i);
    if (!closed.includes(weekday(d)) || orderDates.includes(d)) return d;
  }
  return addDays(from, 1);
}

/** Bagi `total` rata ke n bagian; sisa pembagian diberikan ke bagian awal. 44 ke 3 → 15, 15, 14. */
export function splitEvenly(total: number, n: number): number[] {
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => base + (i < total % n ? 1 : 0));
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function forecastFor(productId: string, days: string[], byDay: Map<string, Map<string, DayRow>>) {
  const normal: number[] = [];
  const soldout: number[] = [];
  const big: string[] = [];
  // Hari terbaru lebih dulu
  for (let i = days.length - 1; i >= 0 && normal.length + soldout.length < WINDOW_DAYS; i--) {
    const rows = byDay.get(days[i])!;
    const r = rows.get(productId);
    if (!r) continue;
    const recorded = [...rows.values()].some((x) => x.produced > 0);
    const carried = i > 0 ? (byDay.get(days[i - 1])!.get(productId)?.kept ?? 0) : 0;
    const touched = r.sold + r.sold_order > 0;
    // Produksi dicatat hari itu, tetapi produk ini tidak dibuat dan tidak ada sisa: bukan "tidak laku"
    if (recorded && r.produced === 0 && !touched && carried === 0) continue;
    if (r.closed && touched && (r.kept ?? 0) + (r.wasted ?? 0) === 0) soldout.push(r.sold);
    else normal.push(r.sold);
    if (r.sold_big > 0) big.push(days[i]);
  }
  const used = [...normal];
  if (normal.length) used.push(...soldout.filter((s) => s > mean(normal)));
  else used.push(...soldout);
  return {
    qty: used.length ? Math.round(mean(used)) : 0,
    days_used: used.length,
    days_seen: normal.length + soldout.length,
    soldout: soldout.length,
    min: used.length ? Math.min(...used) : null,
    max: used.length ? Math.max(...used) : null,
    big,
  };
}

/** Kurangi porsi eceran agar jumlah bobotnya ≤ batas, sebanding, tanpa menyentuh pesanan pelanggan. */
function shrinkRetail(items: PlanItem[], limit: number, weight: (i: PlanItem) => number) {
  const retail = items.map((i) => Math.max(0, i.suggested_qty - i.order_qty));
  const total = retail.reduce((s, q, k) => s + q * weight(items[k]), 0);
  if (total <= limit) return false;
  const ratio = limit / total;
  const exact = retail.map((q, k) => (weight(items[k]) > 0 ? q * ratio : q));
  const next = exact.map(Math.floor);
  let left = limit - next.reduce((s, q, k) => s + q * weight(items[k]), 0);
  // Sisa batas diberikan ke produk dengan pembulatan terbesar
  for (const k of exact
    .map((_, k) => k)
    .sort((a, b) => exact[b] - next[b] - (exact[a] - next[a]))) {
    const w = weight(items[k]);
    if (next[k] < retail[k] && w <= left) {
      next[k] += 1;
      left -= w;
    }
  }
  items.forEach((i, k) => (i.suggested_qty = i.suggested_qty - retail[k] + next[k]));
  return true;
}

export function computePlan(input: {
  today: string;
  target: string;
  closedWeekdays: number[];
  products: PlanProduct[];
  rows: DayRow[];
  /** Tutup hari terakhir sebelum tanggal produksi, null bila belum pernah. */
  lastClosing: string | null;
  orders: PlanOrder[];
  request?: PlanRequest;
}): PlanResult {
  const { today, target, products, request = {} } = input;
  const warnings: string[] = [];
  const byId = new Map(products.map((p) => [p.id, p]));
  const known = (id: string) => {
    if (!byId.has(id))
      throw new PlanError(
        `product_id ${id} bukan produk buatan sendiri yang aktif. Pakai product_id dari get_production_context.`,
      );
  };
  if (target < today) throw new PlanError('Tanggal produksi sudah lewat.');
  if (products.length === 0)
    throw new PlanError('Belum ada produk yang ditandai "dibuat sendiri setiap hari".');

  const byDay = new Map<string, Map<string, DayRow>>();
  for (const r of input.rows) {
    // Hari ini baru dipakai setelah ditutup, karena penjualannya belum lengkap
    if (r.day >= target || r.day > today || (r.day === today && !r.closed)) continue;
    if (!byDay.has(r.day)) byDay.set(r.day, new Map());
    byDay.get(r.day)!.set(r.product_id, r);
  }
  const days = [...byDay.keys()].sort();
  const activeDays = [...new Set(input.rows.map((r) => r.day))].filter((d) => d < target).sort();
  const lastActive = activeDays.at(-1) ?? null;

  // Sisa hanya dipercaya bila hari buka terakhir sudah ditutup (dihitung fisik)
  const leftoverKnown =
    input.lastClosing !== null && (lastActive === null || input.lastClosing >= lastActive);
  if (!leftoverKnown && lastActive)
    warnings.push(
      `Tutup hari ${dayText(lastActive)} belum diisi, jadi sisa belum diperhitungkan dan saran bisa terlalu banyak.`,
    );
  const closingRows = new Map(
    input.rows.filter((r) => r.day === input.lastClosing).map((r) => [r.product_id, r]),
  );
  const leftoverOf = (p: PlanProduct) => {
    if (!leftoverKnown || request.use_leftover === false) return 0;
    const kept = closingRows.get(p.id)?.kept ?? 0;
    // Masih ada penjualan setelah tutup hari: pakai stok terkini
    return input.lastClosing === today ? Math.max(0, Math.min(kept, p.stock)) : kept;
  };

  const shopClosed = input.closedWeekdays.includes(weekday(target));
  if (shopClosed)
    warnings.push(`${dayText(target)} adalah hari tutup, jadi hanya pesanan khusus yang dihitung.`);

  // Pesanan yang sudah dicatat + yang baru disebut pemilik
  const orderQty = new Map<string, number>();
  const add = (id: string, q: number) => orderQty.set(id, (orderQty.get(id) ?? 0) + q);
  const orders = input.orders.filter((o) => o.due_date === target);
  for (const o of orders)
    for (const i of o.items) if (byId.has(i.product_id)) add(i.product_id, i.qty);
  const extras: PlanResult['extra_orders'] = [];
  for (const e of request.extra_orders ?? []) {
    const ids = [...new Set(e.product_ids)];
    ids.forEach(known);
    const pieces = e.total_pieces ?? (e.box_count ?? 0) * (e.pieces_per_box ?? 0);
    if (!ids.length || pieces < 1)
      throw new PlanError(
        `Pesanan "${e.label}" perlu product_ids dan jumlah (total_pieces, atau box_count dan pieces_per_box).`,
      );
    if (pieces > MAX_QTY) throw new PlanError(`Jumlah pesanan "${e.label}" terlalu besar.`);
    const twin = orders.find(
      (o) =>
        (e.box_count && o.box_count === e.box_count) ||
        o.items.filter((i) => byId.has(i.product_id)).reduce((s, i) => s + i.qty, 0) === pieces,
    );
    if (twin && !e.not_duplicate)
      throw new PlanError(
        `Kemungkinan dobel: pesanan "${twin.title}" atas nama ${twin.customer_name} untuk tanggal itu sudah tercatat ` +
          'dan sudah dihitung. Hapus dari extra_orders, atau isi not_duplicate=true bila memang pesanan lain.',
      );
    splitEvenly(pieces, ids.length).forEach((q, k) => add(ids[k], q));
    extras.push({ label: e.label, pieces });
    warnings.push(
      `"${e.label}" (${pieces} buah) hanya ada di rencana ini. Catat juga di menu Pesanan supaya tidak terlewat.`,
    );
  }

  const items: PlanItem[] = products.map((p) => {
    const f = forecastFor(p.id, days, byDay);
    const forecast = shopClosed ? 0 : f.qty;
    const order = orderQty.get(p.id) ?? 0;
    const leftover = leftoverOf(p);
    return {
      product_id: p.id,
      name: p.name,
      category: p.category,
      unit: p.unit,
      unit_cost: p.cost,
      forecast_qty: forecast,
      order_qty: order,
      leftover_qty: leftover,
      suggested_qty: order + Math.max(0, forecast - leftover),
      basis: {
        days_used: f.days_used,
        days_seen: f.days_seen,
        min_sold: f.min,
        max_sold: f.max,
        soldout_days: f.soldout,
        big_days: f.big,
        adjustments: [],
      },
    };
  });
  // Sisa yang menunggu lebih dari semalam (mis. Sabtu ke Senin) belum tentu masih layak jual
  const age = input.lastClosing ? daysBetween(input.lastClosing, target) : 0;
  const leftover = items.reduce((s, i) => s + i.leftover_qty, 0);
  if (age > 1 && leftover > 0)
    warnings.push(
      `Sisa ${leftover} buah berasal dari ${dayText(input.lastClosing!)}, ${age} hari sebelum tanggal produksi. ` +
        'Pastikan masih layak jual; bila tidak, susun rencana tanpa memakai sisa.',
    );
  const itemOf = new Map(items.map((i) => [i.product_id, i]));

  for (const c of request.constraints ?? []) {
    known(c.product_id);
    const i = itemOf.get(c.product_id)!;
    if (c.action !== 'exclude' && c.qty === undefined)
      throw new PlanError(`Batasan ${c.action} untuk ${i.name} perlu qty.`);
    const before = i.suggested_qty;
    const q = c.qty ?? 0;
    const wanted =
      c.action === 'exclude'
        ? 0
        : c.action === 'set'
          ? q
          : c.action === 'min'
            ? Math.max(before, q)
            : Math.min(before, q);
    i.suggested_qty = Math.min(MAX_QTY, Math.max(wanted, i.order_qty));
    if (wanted < i.order_qty)
      warnings.push(`${i.name} tetap dibuat ${i.order_qty} karena sudah dipesan pelanggan.`);
    if (i.suggested_qty !== before)
      i.basis.adjustments.push(
        `${before} → ${i.suggested_qty}: ${c.reason || 'permintaan pemilik'}`,
      );
  }

  const cap = (limit: number, weight: (i: PlanItem) => number, what: string, label: string) => {
    const reserved = items.reduce((s, i) => s + i.order_qty * weight(i), 0);
    if (reserved > limit)
      throw new PlanError(
        `Pesanan pelanggan saja butuh ${what} ${reserved}, melebihi batas ${limit}.`,
      );
    const before = items.map((i) => i.suggested_qty);
    if (shrinkRetail(items, limit - reserved, weight))
      items.forEach((i, k) => {
        if (i.suggested_qty !== before[k])
          i.basis.adjustments.push(`${before[k]} → ${i.suggested_qty}: ${label}`);
      });
  };
  if (request.max_total !== undefined)
    cap(request.max_total, () => 1, 'jumlah', `batas total ${request.max_total} buah`);
  if (request.max_cost !== undefined) {
    const free = items.filter((i) => i.unit_cost === 0 && i.suggested_qty > 0);
    if (free.length)
      warnings.push(
        `Modal ${free.map((i) => i.name).join(', ')} belum diisi, jadi tidak ikut batas modal.`,
      );
    cap(request.max_cost, (i) => i.unit_cost, 'modal Rp', `batas modal Rp${request.max_cost}`);
  }

  if (!shopClosed) {
    const thin = items.filter((i) => i.basis.days_used < MIN_DAYS);
    if (thin.length === items.length)
      warnings.push(
        'Data penjualan masih terlalu sedikit. Anggap angka ini titik awal, bukan patokan.',
      );
    else if (thin.length)
      warnings.push(`Data masih sedikit untuk ${thin.map((i) => i.name).join(', ')}.`);
    const often = items.filter((i) => i.basis.soldout_days >= 2);
    if (often.length)
      warnings.push(
        `${often.length} produk sering habis: ${often.map((i) => i.name).join(', ')}. ` +
          'Permintaan sebenarnya bisa lebih tinggi dari yang tercatat.',
      );
  }
  const bigDays = [...new Set(items.flatMap((i) => i.basis.big_days))].sort();
  if (bigDays.length)
    warnings.push(
      `Rata-rata memuat pembelian besar (10 buah atau lebih sekaligus) pada ${bigDays.length} hari. ` +
        'Tanyakan apakah besok ada pembelian serupa.',
    );

  return {
    target_date: target,
    target_text: dayText(target),
    items,
    total: items.reduce((s, i) => s + i.suggested_qty, 0),
    total_cost: items.reduce((s, i) => s + i.suggested_qty * i.unit_cost, 0),
    orders: orders.map((o) => ({
      title: o.title,
      customer_name: o.customer_name,
      due_time: o.due_time,
      pieces: o.items.reduce((s, i) => s + i.qty, 0),
    })),
    extra_orders: extras,
    warnings,
  };
}
