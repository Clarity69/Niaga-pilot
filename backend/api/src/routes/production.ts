import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { addDays, businessToday, dateStr } from '../lib/dates.js';
import { unwrap } from '../lib/db.js';
import { HttpError } from '../lib/http.js';
import {
  buildPlan,
  expirePending,
  loadOrders,
  nextTarget,
  ordersChangedSince,
  producedProducts,
  productionDaily,
  unclosedDay,
} from '../lib/production.js';
import { alreadySaved } from '../lib/idempotency.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse, uuid } from '../lib/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

/**
 * Produksi & Sisa. Karyawan mencatat jumlah jadi dan tutup hari; pemilik menentukan rencana.
 * Semua perubahan stok terjadi di fungsi SQL (atomik, terkunci per usaha).
 */
export const productionRouter = Router();
productionRouter.use(requireAuth);

const PLAN_FIELDS =
  'id, target_date, status, note, context, approved_at, created_at, created_by_agent_run, approver:profiles!production_plans_approved_by_profile_fk(full_name), items:production_plan_items(product_id, forecast_qty, order_qty, leftover_qty, suggested_qty, final_qty, basis, product:products(name, category, unit))';

async function activePlan(businessId: string, date: string) {
  const rows = unwrap(
    await supabaseAdmin
      .from('production_plans')
      .select(PLAN_FIELDS)
      .eq('business_id', businessId)
      .eq('target_date', date)
      .in('status', ['approved', 'pending_approval'])
      .order('created_at', { ascending: false }),
  );
  const approved = rows.find((r) => r.status === 'approved') ?? null;
  return {
    approved,
    pending: rows.some((r) => r.status === 'pending_approval'),
    orders_changed: approved?.approved_at
      ? await ordersChangedSince(businessId, date, approved.approved_at)
      : false,
  };
}

// GET /api/production/today → papan kerja hari ini + status rencana hari produksi berikutnya
productionRouter.get('/today', async (req, res) => {
  const { businessId } = req.auth!;
  const today = businessToday();
  await expirePending(businessId);
  const [products, rows, open, next, orders, entries, closing] = await Promise.all([
    producedProducts(businessId),
    productionDaily(businessId, today, today),
    unclosedDay(businessId),
    nextTarget(businessId),
    loadOrders(businessId, today, today),
    supabaseAdmin
      .from('production_entries')
      .select('id, product_id, qty, created_at, voided_at, product:products(name, unit)')
      .eq('business_id', businessId)
      .eq('production_date', today)
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('daily_closings')
      .select('closing_date, closed_at, note')
      .eq('business_id', businessId)
      .order('closing_date', { ascending: false })
      .limit(1),
  ]);
  const [plan, nextPlan] = await Promise.all([
    activePlan(businessId, today),
    activePlan(businessId, next),
  ]);
  const day = new Map(rows.map((r) => [r.product_id, r]));
  const reserved = new Map<string, number>();
  for (const o of orders)
    for (const i of o.items) reserved.set(i.product_id, (reserved.get(i.product_id) ?? 0) + i.qty);
  const planQty = new Map(
    ((plan.approved?.items ?? []) as unknown as { product_id: string; final_qty: number }[]).map(
      (i) => [i.product_id, i.final_qty],
    ),
  );
  const lastClosing = unwrap(closing)[0] ?? null;
  res.json({
    data: {
      date: today,
      closed_today: lastClosing?.closing_date === today,
      last_closing: lastClosing,
      unclosed_day: open,
      products: products.map(({ cost: _cost, ...p }) => ({
        ...p,
        produced: day.get(p.id)?.produced ?? 0,
        sold: (day.get(p.id)?.sold ?? 0) + (day.get(p.id)?.sold_order ?? 0),
        reserved: reserved.get(p.id) ?? 0,
        plan_qty: planQty.get(p.id) ?? null,
      })),
      entries: unwrap(entries),
      plan,
      next: { date: next, ...nextPlan },
    },
  });
});

const qtyItem = z.object({ product_id: uuid, qty: z.number().int().min(1).max(5000) }).strict();

// POST /api/production/entries → catat jumlah jadi hari ini (owner & staff)
productionRouter.post('/entries', async (req, res) => {
  const auth = req.auth!;
  const body = parse(
    z.object({ items: z.array(qtyItem).min(1).max(100), client_request_id: uuid }).strict(),
    req.body,
  );
  const repeated = await alreadySaved(
    'production_entries',
    auth.businessId,
    body.client_request_id,
  );
  const total = unwrap(
    await supabaseAdmin.rpc('record_production', {
      p_business_id: auth.businessId,
      p_user_id: auth.userId,
      p_items: body.items,
      p_client_request_id: body.client_request_id,
    }),
  );
  if (!repeated)
    await audit(auth, 'production.record', { qty: total, item_count: body.items.length });
  res.status(201).json({ data: { total } });
});

productionRouter.post('/entries/:id/void', async (req, res) => {
  const auth = req.auth!;
  const { id } = parse(idParam, req.params);
  const entry = unwrap(
    await supabaseAdmin.rpc('void_production', {
      p_business_id: auth.businessId,
      p_user_id: auth.userId,
      p_entry_id: id,
    }),
  ) as { name: string; qty: number };
  await audit(auth, 'production.void', { entry_id: id, ...entry });
  res.json({ data: entry });
});

// POST /api/production/closings → tutup hari: sisa layak jual & dibuang untuk setiap produk
productionRouter.post('/closings', async (req, res) => {
  const auth = req.auth!;
  const body = parse(
    z
      .object({
        date: dateStr,
        items: z
          .array(
            z
              .object({
                product_id: uuid,
                kept: z.number().int().min(0).max(5000),
                wasted: z.number().int().min(0).max(5000),
              })
              .strict(),
          )
          .max(200),
        note: z.string().trim().max(300).optional(),
      })
      .strict(),
    req.body,
  );
  const closingId = unwrap(
    await supabaseAdmin.rpc('close_day', {
      p_business_id: auth.businessId,
      p_user_id: auth.userId,
      p_date: body.date,
      p_items: body.items,
      p_note: body.note ?? null,
    }),
  ) as string;
  const diffs = unwrap(
    await supabaseAdmin
      .from('daily_closing_items')
      .select('difference_qty, kept_qty, wasted_qty, product:products(name)')
      .eq('closing_id', closingId)
      .eq('business_id', auth.businessId),
  );
  const differences = diffs
    .filter((d) => d.difference_qty !== 0)
    .map((d) => ({
      name: (d.product as unknown as { name: string }).name,
      qty: d.difference_qty as number,
    }));
  await audit(auth, 'day.close', {
    date: body.date,
    kept: diffs.reduce((s, d) => s + d.kept_qty, 0),
    wasted: diffs.reduce((s, d) => s + d.wasted_qty, 0),
    differences,
    note: body.note,
  });
  res.status(201).json({ data: { date: body.date, differences } });
});

productionRouter.post('/closings/:date/reopen', async (req, res) => {
  const auth = req.auth!;
  const { date } = parse(z.object({ date: dateStr }), req.params);
  const { error } = await supabaseAdmin.rpc('reopen_day', {
    p_business_id: auth.businessId,
    p_user_id: auth.userId,
    p_date: date,
  });
  if (error?.code === 'P0001') throw new HttpError(400, error.message);
  if (error) throw error;
  await audit(auth, 'day.reopen', { date });
  res.json({ data: { date } });
});

// GET /api/production/history?days=14 → jadi, terjual, sisa, terbuang, selisih per produk per hari
productionRouter.get('/history', async (req, res) => {
  const q = parse(
    z.object({ days: z.coerce.number().int().min(1).max(31).default(14) }),
    req.query,
  );
  const { businessId } = req.auth!;
  const today = businessToday();
  const from = addDays(today, -(q.days - 1));
  const [rows, products, plans] = await Promise.all([
    productionDaily(businessId, from, today),
    producedProducts(businessId),
    supabaseAdmin
      .from('production_plans')
      .select('target_date, items:production_plan_items(product_id, final_qty)')
      .eq('business_id', businessId)
      .eq('status', 'approved')
      .gte('target_date', from)
      .lte('target_date', today),
  ]);
  const planned = new Map<string, number>();
  for (const p of unwrap(plans))
    for (const i of p.items) planned.set(`${p.target_date}:${i.product_id}`, i.final_qty ?? 0);
  const names = new Map(products.map((p) => [p.id, p]));
  res.json({
    data: rows.map((r) => ({
      ...r,
      name: names.get(r.product_id)?.name ?? '',
      unit: names.get(r.product_id)?.unit ?? '',
      planned: planned.get(`${r.day}:${r.product_id}`) ?? null,
    })),
  });
});

// GET /api/production/suggestion?target= → saran dari rumus yang sama dengan agent (pemilik)
productionRouter.get('/suggestion', requireRole('owner'), async (req, res) => {
  const q = parse(z.object({ target: dateStr.optional() }), req.query);
  res.json({ data: await buildPlan(req.auth!.businessId, q.target) });
});

// POST /api/production/plans → pemilik menetapkan rencana sendiri (mis. saat layanan AI tidak tersedia)
productionRouter.post('/plans', requireRole('owner'), async (req, res) => {
  const auth = req.auth!;
  const body = parse(
    z
      .object({
        target_date: dateStr,
        items: z
          .array(z.object({ product_id: uuid, qty: z.number().int().min(0).max(5000) }).strict())
          .min(1)
          .max(200),
        note: z.string().trim().max(300).optional(),
      })
      .strict(),
    req.body,
  );
  const plan = await buildPlan(auth.businessId, body.target_date);
  const final = new Map(body.items.map((i) => [i.product_id, i.qty]));
  const unknown = body.items.filter((i) => !plan.items.some((p) => p.product_id === i.product_id));
  if (unknown.length) throw new HttpError(400, 'Ada produk yang bukan produk buatan sendiri.');
  const missing = plan.items.filter((i) => !final.has(i.product_id));
  if (missing.length)
    throw new HttpError(400, `Jumlah ${missing.map((i) => i.name).join(', ')} belum diisi.`);
  const planId = unwrap(
    await supabaseAdmin.rpc('save_production_plan', {
      p_business_id: auth.businessId,
      p_user_id: auth.userId,
      p_run_id: null,
      p_target_date: plan.target_date,
      p_status: 'approved',
      p_note: body.note ?? null,
      p_context: { warnings: plan.warnings, orders: plan.orders },
      p_items: plan.items.map((i) => ({ ...i, final_qty: final.get(i.product_id) })),
    }),
  );
  const total = body.items.reduce((s, i) => s + i.qty, 0);
  await audit(auth, 'plan.manual', { plan_id: planId, date: plan.target_date, qty: total });
  res.status(201).json({ data: { id: planId, target_date: plan.target_date, total } });
});
