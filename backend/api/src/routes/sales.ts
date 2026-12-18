import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { unwrap } from '../lib/db.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse, uuid } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';

export const salesRouter = Router();
salesRouter.use(requireAuth);

// Tanggal filter (YYYY-MM-DD) ditafsirkan dalam zona waktu usaha (WITA, UTC+8).
const BUSINESS_UTC_OFFSET = '+08:00';
const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'format tanggal YYYY-MM-DD')
  // Tolak tanggal mustahil seperti 2026-13-01 atau 2026-02-30
  .refine((d) => {
    const t = new Date(`${d}T00:00:00Z`);
    return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d);
  }, 'tanggal tidak valid');

const listQuery = z.object({
  from: dateStr.optional(),
  to: dateStr.optional(),
  channel: z.enum(['offline', 'whatsapp', 'online']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});

function nextDay(d: string): string {
  const date = new Date(`${d}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

// GET /api/sales?from=&to=&channel=&page=&page_size=
salesRouter.get('/', async (req, res) => {
  const q = parse(listQuery, req.query);
  let query = supabaseAdmin
    .from('sales')
    .select(
      'id, channel, total, created_at, customer:customers(id, name, area), sale_items(count)',
      { count: 'exact' },
    )
    .eq('business_id', req.auth!.businessId)
    .order('created_at', { ascending: false })
    .range((q.page - 1) * q.page_size, q.page * q.page_size - 1);
  if (q.from) query = query.gte('created_at', `${q.from}T00:00:00${BUSINESS_UTC_OFFSET}`);
  if (q.to) query = query.lt('created_at', `${nextDay(q.to)}T00:00:00${BUSINESS_UTC_OFFSET}`);
  if (q.channel) query = query.eq('channel', q.channel);

  const { data, count, error } = await query;
  if (error) throw error;
  res.json({
    data: (data ?? []).map(({ sale_items, ...s }) => ({
      ...s,
      item_count: sale_items?.[0]?.count ?? 0,
    })),
    total: count ?? 0,
    page: q.page,
    page_size: q.page_size,
  });
});

salesRouter.get('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const sale = unwrap(
    await supabaseAdmin
      .from('sales')
      .select(
        'id, channel, total, created_at, customer:customers(id, name, phone, area), sale_items(id, qty, price, product:products(id, sku, name, unit))',
      )
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .single(),
    'Transaksi tidak ditemukan.',
  );
  res.json({ data: sale });
});

const saleInput = z.object({
  channel: z.enum(['offline', 'whatsapp', 'online']).default('offline'),
  customer_id: uuid.nullable().optional(),
  items: z
    .array(z.object({ product_id: uuid, qty: z.number().int().min(1, 'minimal 1').max(1000) }))
    .min(1, 'pilih minimal satu produk')
    .max(50),
});

// POST /api/sales — catat penjualan (owner & staff). Harga & stok diproses atomik di database.
salesRouter.post('/', async (req, res) => {
  const input = parse(saleInput, req.body);
  const saleId = unwrap(
    await supabaseAdmin.rpc('create_sale', {
      p_business_id: req.auth!.businessId,
      p_user_id: req.auth!.userId,
      p_customer_id: input.customer_id ?? null,
      p_channel: input.channel,
      p_items: input.items,
    }),
  );
  const sale = unwrap(
    await supabaseAdmin
      .from('sales')
      .select('id, total, channel, created_at')
      .eq('id', saleId)
      .single(),
  );
  await audit(req.auth!, 'sale.create', {
    sale_id: saleId,
    total: Number(sale.total),
    item_count: input.items.length,
    channel: input.channel,
  });
  res.status(201).json({ data: sale });
});
