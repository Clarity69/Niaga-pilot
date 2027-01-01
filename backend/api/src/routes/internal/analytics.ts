import { Router } from 'express';
import { z } from 'zod';
import { unwrap } from '../../lib/db.js';
import { supabaseAdmin } from '../../lib/supabase.js';
import { parse, uuid } from '../../lib/validate.js';
import { days, pct } from './shared.js';

/** Data baca untuk agent: penjualan, produk, dan stok. Tidak ada yang mengubah data. */
export const analyticsInternal = Router();

const idList = z
  .string()
  .optional()
  .transform((s) =>
    s
      ? s
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
      : [],
  )
  .pipe(z.array(uuid).max(100));

analyticsInternal.get('/sales-summary', async (req, res) => {
  const q = parse(z.object({ days: days(7) }), req.query);
  const s = unwrap(
    await supabaseAdmin.rpc('analytics_summary', {
      p_business_id: req.internal!.businessId,
      p_days: q.days,
    }),
  ) as Record<string, number>;
  res.json({
    ...s,
    revenue_change_pct: pct(Number(s.revenue), Number(s.revenue_prev)),
    transactions_change_pct: pct(Number(s.transactions), Number(s.transactions_prev)),
    units_change_pct: pct(Number(s.units), Number(s.units_prev)),
  });
});

analyticsInternal.get('/top-products', async (req, res) => {
  const q = parse(
    z.object({
      days: days(7),
      limit: z.coerce.number().int().min(1).max(30).default(5),
      order: z.enum(['desc', 'asc', 'decline']).default('desc'),
    }),
    req.query,
  );
  const rows = unwrap(
    await supabaseAdmin.rpc('analytics_top_products', {
      p_business_id: req.internal!.businessId,
      p_days: q.days,
      p_limit: q.order === 'decline' ? 50 : q.limit,
      p_order: q.order === 'asc' ? 'asc' : 'desc',
    }),
  ) as { units: number; units_prev: number; [k: string]: unknown }[];
  let out = rows.map((r) => ({ ...r, units_change: r.units - r.units_prev }));
  // decline = produk dengan penurunan unit terbesar dibanding periode sebelumnya
  if (q.order === 'decline')
    out = out.sort((a, b) => a.units_change - b.units_change).slice(0, q.limit);
  res.json({ period_days: q.days, order: q.order, products: out });
});

analyticsInternal.get('/stock-levels', async (req, res) => {
  const q = parse(
    z.object({ filter: z.enum(['all', 'critical', 'out_of_stock']).default('all') }),
    req.query,
  );
  const businessId = req.internal!.businessId;
  const [products, series, onOrderRows, usageRows] = await Promise.all([
    supabaseAdmin
      .from('products')
      .select(
        'id, sku, name, category, unit, stock, min_stock, price, cost, is_raw_material, supplier_id, supplier:suppliers(name, is_local)',
      )
      .eq('business_id', businessId)
      .eq('is_active', true)
      .eq('is_produced', false) // produk buatan harian diatur lewat rencana produksi
      .order('name'),
    supabaseAdmin.rpc('product_sales_series', { p_business_id: businessId, p_days: 14 }),
    // Barang yang sudah dipesan tetapi belum diterima (PO menunggu persetujuan atau terkirim)
    supabaseAdmin
      .from('po_items')
      .select('product_id, qty, po:purchase_orders!inner(status)')
      .eq('business_id', businessId)
      .in('po.status', ['pending_approval', 'sent']),
    // Pemakaian bahan baku (mutasi keluar) 14 hari terakhir; bahan baku tidak punya penjualan
    supabaseAdmin
      .from('stock_movements')
      .select('product_id, qty, product:products!inner(is_raw_material)')
      .eq('business_id', businessId)
      .eq('type', 'out')
      .eq('product.is_raw_material', true)
      .gte('created_at', new Date(Date.now() - 14 * 86_400_000).toISOString()),
  ]);
  const onOrder = new Map<string, number>();
  for (const r of unwrap(onOrderRows) as { product_id: string; qty: number }[]) {
    onOrder.set(r.product_id, (onOrder.get(r.product_id) ?? 0) + r.qty);
  }
  const rows = unwrap(products);
  // Rata-rata terjual per hari selama 14 hari: dasar menghitung jumlah restok
  const avg = new Map(
    (unwrap(series) as { product_id: string; daily_units: number[] }[]).map((r) => [
      r.product_id,
      Math.round((r.daily_units.reduce((a, b) => a + b, 0) / 14) * 10) / 10,
    ]),
  );
  const usage = new Map<string, number>();
  for (const r of unwrap(usageRows) as { product_id: string; qty: number }[]) {
    usage.set(r.product_id, (usage.get(r.product_id) ?? 0) + r.qty);
  }
  for (const [id, total] of usage) avg.set(id, Math.round((total / 14) * 10) / 10);
  const filtered = rows.filter((p) =>
    q.filter === 'critical'
      ? p.stock <= p.min_stock
      : q.filter === 'out_of_stock'
        ? p.stock <= 0
        : true,
  );
  res.json({
    filter: q.filter,
    products: filtered.map(({ id, supplier, ...p }) => {
      const s = supplier as { name?: string; is_local?: boolean } | null;
      return {
        product_id: id,
        ...p,
        avg_daily_units: avg.get(id) ?? 0,
        on_order: onOrder.get(id) ?? 0,
        // Saran jumlah restok untuk 7 hari ke depan, dihitung server (bukan oleh LLM)
        restock_qty: Math.max(
          0,
          Math.ceil((avg.get(id) ?? 0) * 7 + p.min_stock - p.stock - (onOrder.get(id) ?? 0)),
        ),
        supplier_name: s?.name ?? null,
        supplier_is_local: s?.is_local ?? null,
        status: p.stock <= 0 ? 'habis' : p.stock <= p.min_stock ? 'kritis' : 'aman',
      };
    }),
  });
});

analyticsInternal.get('/product-series', async (req, res) => {
  const rows = unwrap(
    await supabaseAdmin.rpc('product_sales_series', {
      p_business_id: req.internal!.businessId,
      p_days: 30,
    }),
  );
  res.json({ products: rows });
});

analyticsInternal.get('/stockout', async (req, res) => {
  const q = parse(z.object({ product_ids: idList, days: days(14) }), req.query);
  const rows = unwrap(
    await supabaseAdmin.rpc('analytics_stockout', {
      p_business_id: req.internal!.businessId,
      p_days: q.days,
    }),
  ) as { product_id: string; status: string }[];
  const out = q.product_ids.length
    ? rows.filter((r) => q.product_ids.includes(r.product_id))
    : rows.filter((r) => r.status !== 'aman');
  res.json({ basis_days: q.days, products: out });
});

analyticsInternal.get('/sales-by-area', async (req, res) => {
  const q = parse(z.object({ days: days(30) }), req.query);
  const rows = unwrap(
    await supabaseAdmin.rpc('analytics_by_area', {
      p_business_id: req.internal!.businessId,
      p_days: q.days,
    }),
  );
  res.json({ period_days: q.days, areas: rows });
});

analyticsInternal.get('/suppliers', async (req, res) => {
  const q = parse(z.object({ product_id: uuid.optional() }), req.query);
  const businessId = req.internal!.businessId;
  const [suppliers, products] = await Promise.all([
    supabaseAdmin
      .from('suppliers')
      .select('id, name, contact, is_local, webhook_url')
      .eq('business_id', businessId)
      .order('name'),
    supabaseAdmin
      .from('products')
      .select('id, name, unit, cost, stock, min_stock, supplier_id')
      .eq('business_id', businessId)
      .eq('is_active', true),
  ]);
  const prods = unwrap(products);
  const out = unwrap(suppliers)
    .map((s) => ({
      supplier_id: s.id,
      name: s.name,
      contact: s.contact,
      is_local: s.is_local,
      can_receive_po: Boolean(s.webhook_url), // tanpa webhook PO tetap bisa dikirim ke webhook default
      products: prods
        .filter((p) => p.supplier_id === s.id)
        .map((p) => ({
          product_id: p.id,
          name: p.name,
          unit: p.unit,
          unit_cost: Number(p.cost),
          stock: p.stock,
          min_stock: p.min_stock,
        })),
    }))
    .filter((s) => !q.product_id || s.products.some((p) => p.product_id === q.product_id));
  res.json({ suppliers: out });
});
