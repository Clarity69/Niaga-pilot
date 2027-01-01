import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { businessToday, dateStr } from '../lib/dates.js';
import { unwrap } from '../lib/db.js';
import { HttpError } from '../lib/http.js';
import { alreadySaved } from '../lib/idempotency.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse, uuid } from '../lib/validate.js';
import { requireAuth, type AuthContext } from '../middleware/auth.js';

/**
 * Pesanan khusus (Snack Box, arem-arem jumlah besar, dll.). Isinya dicatat per varian karena
 * mengikuti budget pemesan. Owner & staff boleh mencatat; semua perubahan masuk log aktivitas.
 */
export const ordersRouter = Router();
ordersRouter.use(requireAuth);

const FIELDS =
  'id, customer_name, title, due_date, due_time, box_count, total_price, deposit, note, status, sale_id, cancel_reason, created_at, updated_at, items:special_order_items(product_id, qty, product:products(name, unit, is_produced))';

ordersRouter.get('/', async (req, res) => {
  const q = parse(z.object({ status: z.enum(['active', 'history']).default('active') }), req.query);
  const base = supabaseAdmin
    .from('special_orders')
    .select(FIELDS)
    .eq('business_id', req.auth!.businessId)
    .limit(100);
  const rows = unwrap(
    q.status === 'active'
      ? await base.eq('status', 'confirmed').order('due_date').order('due_time')
      : await base.neq('status', 'confirmed').order('updated_at', { ascending: false }),
  );
  res.json({ data: rows, today: businessToday() });
});

const money = z.number().int('harus rupiah bulat').min(0).max(1_000_000_000);
const orderInput = z
  .object({
    customer_name: z.string().trim().min(1, 'nama pemesan wajib diisi').max(80),
    title: z.string().trim().min(1, 'jenis pesanan wajib diisi').max(80),
    due_date: dateStr,
    due_time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'format jam HH:MM')
      .nullable(),
    box_count: z.number().int().min(1).max(2000).nullable(),
    total_price: money,
    deposit: money.default(0),
    note: z.string().trim().max(500).nullable(),
    items: z
      .array(z.object({ product_id: uuid, qty: z.number().int().min(1).max(20_000) }).strict())
      .min(1, 'isi pesanan minimal satu produk')
      .max(50),
    client_request_id: uuid.optional(),
  })
  .strict();

async function save(auth: AuthContext, id: string | null, raw: unknown) {
  const { items, client_request_id, ...order } = parse(orderInput, raw);
  if (order.deposit > order.total_price)
    throw new HttpError(400, 'Uang muka tidak boleh melebihi total harga.');
  const repeated =
    !id &&
    !!client_request_id &&
    (await alreadySaved('special_orders', auth.businessId, client_request_id));
  const orderId = unwrap(
    await supabaseAdmin.rpc('save_special_order', {
      p_business_id: auth.businessId,
      p_user_id: auth.userId,
      p_id: id,
      p_order: order,
      p_items: items,
      p_client_request_id: client_request_id ?? null,
    }),
  ) as string;
  if (repeated) return orderId;
  await audit(auth, id ? 'order.update' : 'order.create', {
    order_id: orderId,
    title: order.title,
    date: order.due_date,
    total: order.total_price,
    deposit: order.deposit,
    qty: items.reduce((s, i) => s + i.qty, 0),
  });
  return orderId;
}

ordersRouter.post('/', async (req, res) => {
  res.status(201).json({ data: { id: await save(req.auth!, null, req.body) } });
});

ordersRouter.put('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  res.json({ data: { id: await save(req.auth!, id, req.body) } });
});

// Serahkan pesanan: stok isi berkurang dan nilainya masuk penjualan
ordersRouter.post('/:id/complete', async (req, res) => {
  const auth = req.auth!;
  const { id } = parse(idParam, req.params);
  const body = parse(
    z.object({ payment_method: z.enum(['cash', 'qris', 'transfer']) }).strict(),
    req.body,
  );
  const saleId = unwrap(
    await supabaseAdmin.rpc('complete_special_order', {
      p_business_id: auth.businessId,
      p_user_id: auth.userId,
      p_order_id: id,
      p_payment_method: body.payment_method,
    }),
  ) as string;
  const sale = unwrap(
    await supabaseAdmin.from('sales').select('total, stock_warning').eq('id', saleId).single(),
  );
  await audit(auth, 'order.complete', { order_id: id, sale_id: saleId, total: Number(sale.total) });
  res.json({ data: { sale_id: saleId, ...sale } });
});

ordersRouter.post('/:id/cancel', async (req, res) => {
  const auth = req.auth!;
  const { id } = parse(idParam, req.params);
  const { reason } = parse(
    z.object({ reason: z.string().trim().min(5, 'alasan minimal 5 karakter').max(300) }).strict(),
    req.body,
  );
  const rows = unwrap(
    await supabaseAdmin
      .from('special_orders')
      .update({ status: 'cancelled', cancel_reason: reason, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('business_id', auth.businessId)
      .eq('status', 'confirmed')
      .select('title, due_date, deposit'),
  );
  if (!rows.length)
    throw new HttpError(409, 'Pesanan tidak ditemukan atau sudah selesai/dibatalkan.');
  await audit(auth, 'order.cancel', {
    order_id: id,
    title: rows[0].title,
    date: rows[0].due_date,
    deposit: Number(rows[0].deposit),
    note: reason,
  });
  res.json({ data: { id } });
});
