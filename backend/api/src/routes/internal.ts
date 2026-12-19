import { Router } from 'express';
import { z } from 'zod';
import { auditAgent } from '../lib/audit.js';
import { unwrap } from '../lib/db.js';
import { HttpError } from '../lib/http.js';
import { generateReport } from '../lib/reports.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse, uuid } from '../lib/validate.js';
import { requireInternal } from '../middleware/internal.js';

/**
 * Endpoint internal untuk tool AI agent (AGENT.md §3, §5.2). Hanya AI service (X-Internal-Token).
 * Prinsip:
 * - Agent tidak pernah menulis SQL; setiap endpoint punya parameter tervalidasi.
 * - Angka penting (harga, modal, total) selalu dihitung server, bukan diambil dari LLM.
 * - Agent hanya boleh membuat DRAF dan PERMINTAAN persetujuan (pending_actions);
 *   eksekusi aksi kritis hanya lewat /api/approvals oleh owner (F8).
 */
export const internalRouter = Router();
internalRouter.use(requireInternal);

const days = (def: number) => z.coerce.number().int().min(1).max(90).default(def);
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

const pct = (cur: number, prev: number) =>
  prev ? Math.round(((cur - prev) / prev) * 1000) / 10 : null;

// ---------------------------------------------------------------- READ

internalRouter.get('/sales-summary', async (req, res) => {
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

internalRouter.get('/top-products', async (req, res) => {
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

internalRouter.get('/stock-levels', async (req, res) => {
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
        ? p.stock === 0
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
        status: p.stock === 0 ? 'habis' : p.stock <= p.min_stock ? 'kritis' : 'aman',
      };
    }),
  });
});

internalRouter.get('/product-series', async (req, res) => {
  const rows = unwrap(
    await supabaseAdmin.rpc('product_sales_series', {
      p_business_id: req.internal!.businessId,
      p_days: 30,
    }),
  );
  res.json({ products: rows });
});

internalRouter.get('/stockout', async (req, res) => {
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

internalRouter.get('/sales-by-area', async (req, res) => {
  const q = parse(z.object({ days: days(30) }), req.query);
  const rows = unwrap(
    await supabaseAdmin.rpc('analytics_by_area', {
      p_business_id: req.internal!.businessId,
      p_days: q.days,
    }),
  );
  res.json({ period_days: q.days, areas: rows });
});

internalRouter.get('/suppliers', async (req, res) => {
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

// ---------------------------------------------------------------- WRITE-SAFE (draf)

async function loadProducts(businessId: string, ids: string[]) {
  const rows = unwrap(
    await supabaseAdmin
      .from('products')
      .select(
        'id, name, unit, price, cost, stock, min_stock, supplier_id, is_active, is_raw_material',
      )
      .eq('business_id', businessId)
      .in('id', ids),
  );
  const map = new Map(rows.map((r) => [r.id, r]));
  const missing = ids.filter((id) => !map.get(id)?.is_active);
  if (missing.length) {
    throw new HttpError(
      400,
      `Produk tidak ditemukan atau nonaktif: ${missing.join(', ')}. Gunakan product_id dari hasil tool.`,
    );
  }
  return map;
}

/** Promo dan perubahan harga hanya untuk produk yang dijual, bukan bahan baku. */
function assertSellable(p: { name: string; is_raw_material: boolean }) {
  if (p.is_raw_material) {
    throw new HttpError(
      400,
      `${p.name} adalah bahan baku (tidak dijual), jadi tidak bisa dipromosikan atau diubah harga jualnya.`,
    );
  }
}

internalRouter.post('/purchase-orders', async (req, res) => {
  const { businessId, runId } = req.internal!;
  const body = parse(
    z
      .object({
        supplier_id: uuid,
        items: z
          .array(z.object({ product_id: uuid, qty: z.number().int().min(1).max(1000) }).strict())
          .min(1)
          .max(30),
        note: z.string().trim().max(500).optional(),
      })
      .strict(),
    req.body,
  );
  const ids = [...new Set(body.items.map((i) => i.product_id))];
  if (ids.length !== body.items.length)
    throw new HttpError(400, 'Produk yang sama tidak boleh muncul dua kali dalam satu PO.');

  const supplier = unwrap(
    await supabaseAdmin
      .from('suppliers')
      .select('id, name, is_local')
      .eq('id', body.supplier_id)
      .eq('business_id', businessId)
      .maybeSingle(),
    'Supplier tidak ditemukan. Gunakan supplier_id dari get_suppliers.',
  );
  const products = await loadProducts(businessId, ids);
  const wrong = ids.filter((id) => products.get(id)!.supplier_id !== supplier.id);
  if (wrong.length) {
    throw new HttpError(
      400,
      `Produk ${wrong.map((id) => products.get(id)!.name).join(', ')} tidak dipasok oleh ${supplier.name}. Cek get_suppliers.`,
    );
  }

  // Harga beli selalu dari data produk (modal), bukan dari LLM.
  const items = body.items.map((i) => {
    const p = products.get(i.product_id)!;
    return {
      product_id: p.id,
      name: p.name,
      unit: p.unit,
      qty: i.qty,
      unit_cost: Number(p.cost),
      subtotal: i.qty * Number(p.cost),
    };
  });
  const total = items.reduce((s, i) => s + i.subtotal, 0);

  const po = unwrap(
    await supabaseAdmin
      .from('purchase_orders')
      .insert({
        business_id: businessId,
        supplier_id: supplier.id,
        status: 'draft',
        total,
        note: body.note ?? null,
        created_by_agent_run: runId,
      })
      .select('id, status, created_at')
      .single(),
  );
  const { error } = await supabaseAdmin.from('po_items').insert(
    items.map((i) => ({
      business_id: businessId,
      po_id: po.id,
      product_id: i.product_id,
      qty: i.qty,
      unit_cost: i.unit_cost,
    })),
  );
  if (error) {
    await supabaseAdmin.from('purchase_orders').delete().eq('id', po.id); // jangan tinggalkan PO tanpa item
    throw new HttpError(500, 'Gagal menyimpan item PO.');
  }
  await auditAgent(businessId, runId, 'po.draft_created', {
    po_id: po.id,
    supplier: supplier.name,
    total,
  });
  res.status(201).json({
    po_id: po.id,
    status: po.status,
    supplier: { supplier_id: supplier.id, name: supplier.name, is_local: supplier.is_local },
    items,
    total,
  });
});

internalRouter.post('/promotions', async (req, res) => {
  const { businessId, runId } = req.internal!;
  const body = parse(
    z
      .object({
        product_id: uuid,
        discount_pct: z.number().min(5).max(50),
        days: z.number().int().min(1).max(30),
      })
      .strict(),
    req.body,
  );
  const p = (await loadProducts(businessId, [body.product_id])).get(body.product_id)!;
  assertSellable(p);
  const discounted = Math.round(Number(p.price) * (1 - body.discount_pct / 100));
  if (discounted < Number(p.cost)) {
    throw new HttpError(
      400,
      `Diskon ${body.discount_pct}% membuat harga (Rp${discounted}) di bawah modal (Rp${Number(p.cost)}). Pilih diskon lebih kecil.`,
    );
  }
  // Tanggal sementara; saat disetujui, periode promo dihitung ulang mulai hari persetujuan (F8).
  const start = new Date();
  const end = new Date(start.getTime() + body.days * 86_400_000);
  const promo = unwrap(
    await supabaseAdmin
      .from('promotions')
      .insert({
        business_id: businessId,
        product_id: p.id,
        discount_pct: body.discount_pct,
        start_at: start.toISOString(),
        end_at: end.toISOString(),
        status: 'draft',
        created_by_agent_run: runId,
      })
      .select('id, status')
      .single(),
  );
  await auditAgent(businessId, runId, 'promo.draft_created', {
    promo_id: promo.id,
    product: p.name,
    discount_pct: body.discount_pct,
  });
  res.status(201).json({
    promo_id: promo.id,
    status: promo.status,
    product: { product_id: p.id, name: p.name, price: Number(p.price), cost: Number(p.cost) },
    discount_pct: body.discount_pct,
    discounted_price: discounted,
    days: body.days,
  });
});

// ---------------------------------------------------------------- KRITIS → pending_actions saja

const reason = z.string().trim().min(10, 'alasan minimal 10 karakter, sertakan angka').max(1000);
const pendingInput = z.discriminatedUnion('action_type', [
  z.object({ action_type: z.literal('send_po'), po_id: uuid, reason }).strict(),
  z.object({ action_type: z.literal('apply_promo'), promo_id: uuid, reason }).strict(),
  z
    .object({
      action_type: z.literal('update_price'),
      product_id: uuid,
      new_price: z.number().positive(),
      reason,
    })
    .strict(),
  z
    .object({
      action_type: z.literal('adjust_stock'),
      product_id: uuid,
      qty: z.number().int().min(0).max(100_000),
      reason,
    })
    .strict(),
]);

async function assertNoOpenAction(businessId: string, key: string, value: string) {
  const { data } = await supabaseAdmin
    .from('pending_actions')
    .select('id')
    .eq('business_id', businessId)
    .eq('status', 'pending')
    .eq(`payload->>${key}`, value)
    .limit(1);
  if (data?.length)
    throw new HttpError(409, 'Sudah ada permintaan persetujuan yang menunggu untuk objek ini.');
}

internalRouter.post('/pending-actions', async (req, res) => {
  const { businessId, runId } = req.internal!;
  const body = parse(pendingInput, req.body);
  let payload: Record<string, unknown>;
  // Status draf → pending_approval diubah SETELAH pending_action tersimpan (lihat bawah).
  let markTarget: { table: 'purchase_orders' | 'promotions'; id: string } | null = null;

  if (body.action_type === 'send_po') {
    const po = unwrap(
      await supabaseAdmin
        .from('purchase_orders')
        .select(
          'id, status, total, note, supplier:suppliers(id, name, is_local, webhook_url), po_items(qty, unit_cost, product:products(id, name, unit))',
        )
        .eq('id', body.po_id)
        .eq('business_id', businessId)
        .maybeSingle(),
      'PO tidak ditemukan. Buat dulu dengan create_draft_po.',
    );
    if (po.status !== 'draft')
      throw new HttpError(400, `PO berstatus "${po.status}", hanya PO draft yang bisa diajukan.`);
    await assertNoOpenAction(businessId, 'po_id', po.id);
    const supplier = po.supplier as unknown as {
      id: string;
      name: string;
      is_local: boolean;
      webhook_url: string | null;
    };
    payload = {
      po_id: po.id,
      supplier: {
        supplier_id: supplier.id,
        name: supplier.name,
        is_local: supplier.is_local,
        has_webhook: Boolean(supplier.webhook_url),
      },
      items: (
        po.po_items as unknown as {
          qty: number;
          unit_cost: number;
          product: { id: string; name: string; unit: string };
        }[]
      ).map((i) => ({
        product_id: i.product.id,
        name: i.product.name,
        unit: i.product.unit,
        qty: i.qty,
        unit_cost: Number(i.unit_cost),
        subtotal: i.qty * Number(i.unit_cost),
      })),
      total: Number(po.total),
      note: po.note,
    };
    markTarget = { table: 'purchase_orders', id: po.id };
  } else if (body.action_type === 'apply_promo') {
    const promo = unwrap(
      await supabaseAdmin
        .from('promotions')
        .select(
          'id, status, discount_pct, start_at, end_at, product:products(id, name, price, cost)',
        )
        .eq('id', body.promo_id)
        .eq('business_id', businessId)
        .maybeSingle(),
      'Promo tidak ditemukan. Buat dulu dengan create_draft_promo.',
    );
    if (promo.status !== 'draft')
      throw new HttpError(
        400,
        `Promo berstatus "${promo.status}", hanya promo draft yang bisa diajukan.`,
      );
    await assertNoOpenAction(businessId, 'promo_id', promo.id);
    const p = promo.product as unknown as { id: string; name: string; price: number; cost: number };
    const days = Math.round((Date.parse(promo.end_at) - Date.parse(promo.start_at)) / 86_400_000);
    payload = {
      promo_id: promo.id,
      product: { product_id: p.id, name: p.name, price: Number(p.price), cost: Number(p.cost) },
      discount_pct: Number(promo.discount_pct),
      discounted_price: Math.round(Number(p.price) * (1 - Number(promo.discount_pct) / 100)),
      days,
    };
    markTarget = { table: 'promotions', id: promo.id };
  } else {
    const p = (await loadProducts(businessId, [body.product_id])).get(body.product_id)!;
    await assertNoOpenAction(businessId, 'product_id', p.id);
    if (body.action_type === 'update_price') {
      assertSellable(p);
      const old = Number(p.price);
      if (body.new_price === old)
        throw new HttpError(400, 'Harga baru sama dengan harga sekarang.');
      if (Math.abs(body.new_price - old) / old > 0.5) {
        throw new HttpError(
          400,
          'Perubahan harga lebih dari 50% tidak boleh diusulkan agent; pemilik perlu mengubahnya manual.',
        );
      }
      if (body.new_price < Number(p.cost))
        throw new HttpError(400, `Harga baru di bawah modal (Rp${Number(p.cost)}).`);
      payload = {
        product_id: p.id,
        name: p.name,
        old_price: old,
        new_price: body.new_price,
        change_pct: pct(body.new_price, old),
        cost: Number(p.cost),
        new_margin_pct:
          Math.round(((body.new_price - Number(p.cost)) / body.new_price) * 1000) / 10,
      };
    } else {
      if (body.qty === p.stock)
        throw new HttpError(
          400,
          `Stok fisik sama dengan stok tercatat (${p.stock}); tidak perlu koreksi.`,
        );
      payload = {
        product_id: p.id,
        name: p.name,
        unit: p.unit,
        current_stock: p.stock,
        new_stock: body.qty,
        delta: body.qty - p.stock,
      };
    }
  }

  const action = unwrap(
    await supabaseAdmin
      .from('pending_actions')
      .insert({
        run_id: runId,
        business_id: businessId,
        action_type: body.action_type,
        payload,
        reason_from_agent: body.reason,
      })
      .select('id, status, created_at')
      .single(),
  );
  if (markTarget) {
    const { error } = await supabaseAdmin
      .from(markTarget.table)
      .update({ status: 'pending_approval' })
      .eq('id', markTarget.id)
      .eq('status', 'draft');
    if (error) {
      await supabaseAdmin.from('pending_actions').delete().eq('id', action.id);
      throw new HttpError(500, 'Gagal mengajukan persetujuan. Coba lagi.');
    }
  }
  await auditAgent(businessId, runId, 'approval.requested', {
    pending_action_id: action.id,
    action_type: body.action_type,
  });
  res.status(201).json({
    pending_action_id: action.id,
    status: action.status,
    action_type: body.action_type,
    payload,
  });
});

// ---------------------------------------------------------------- WRITE-SAFE: laporan

// POST /internal/reports { period_days } → PDF + CSV di Storage + baris reports (run_id = run agent)
internalRouter.post('/reports', async (req, res) => {
  const body = parse(
    z.object({ period_days: z.number().int().min(1).max(90).default(7) }),
    req.body,
  );
  const { businessId, runId } = req.internal!;
  const report = await generateReport({
    businessId,
    days: body.period_days,
    runId,
    createdBy: 'AI agent NiagaPilot',
  });
  await auditAgent(businessId, runId, 'report.generated', {
    title: report.title,
    report_ids: report.files.map((f) => f.id),
  });
  res.status(201).json({
    report_id: report.files.find((f) => f.format === 'pdf')?.id,
    title: report.title,
    files: report.files.map((f) => ({ id: f.id, format: f.format })),
    highlights: report.highlights,
  });
});
