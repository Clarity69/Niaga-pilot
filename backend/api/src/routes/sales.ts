import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { addDays, BUSINESS_UTC_OFFSET, businessToday, dateStr } from '../lib/dates.js';
import { unwrap } from '../lib/db.js';
import { alreadySaved } from '../lib/idempotency.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse, uuid } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';

export const salesRouter = Router();
salesRouter.use(requireAuth);

const listQuery = z.object({
  from: dateStr.optional(),
  to: dateStr.optional(),
  channel: z.enum(['offline', 'whatsapp', 'online']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});

// GET /api/sales?from=&to=&channel=&page=&page_size=
salesRouter.get('/', async (req, res) => {
  const q = parse(listQuery, req.query);
  let query = supabaseAdmin
    .from('sales')
    .select(
      'id, channel, total, payment_method, customer_name, stock_warning, special_order_id, voided_at, created_at, sale_items(count)',
      { count: 'exact' },
    )
    .eq('business_id', req.auth!.businessId)
    .order('created_at', { ascending: false })
    .range((q.page - 1) * q.page_size, q.page * q.page_size - 1);
  if (q.from) query = query.gte('created_at', `${q.from}T00:00:00${BUSINESS_UTC_OFFSET}`);
  if (q.to) query = query.lt('created_at', `${addDays(q.to, 1)}T00:00:00${BUSINESS_UTC_OFFSET}`);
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

// GET /api/sales/today → rekap hari ini per metode pembayaran, untuk mencocokkan laci kas
salesRouter.get('/today', async (req, res) => {
  const today = businessToday();
  const rows: {
    total: number;
    payment_method: 'cash' | 'qris' | 'transfer';
    voided_at: string | null;
    stock_warning: boolean;
    order: { deposit: number } | null;
  }[] = [];
  for (let from = 0; ; from += 1000) {
    const page = unwrap(
      await supabaseAdmin
        .from('sales')
        .select(
          'total, payment_method, voided_at, stock_warning, order:special_orders!sales_special_order_fk(deposit)',
        )
        .eq('business_id', req.auth!.businessId)
        .gte('created_at', `${today}T00:00:00${BUSINESS_UTC_OFFSET}`)
        .lt('created_at', `${addDays(today, 1)}T00:00:00${BUSINESS_UTC_OFFSET}`)
        .order('id')
        .range(from, from + 999),
    );
    rows.push(...(page as unknown as typeof rows));
    if (page.length < 1000) break;
  }
  // Uang muka pesanan yang dicatat hari ini: ikut masuk laci, walau pesanannya belum diserahkan
  const newDeposits = unwrap(
    await supabaseAdmin
      .from('special_orders')
      .select('deposit')
      .eq('business_id', req.auth!.businessId)
      .gt('deposit', 0)
      .gte('created_at', `${today}T00:00:00${BUSINESS_UTC_OFFSET}`),
  ).reduce((s, o) => s + Number(o.deposit), 0);
  const valid = rows.filter((r) => !r.voided_at);
  // Uang muka pesanan sudah diterima sebelumnya, jadi tidak ikut uang masuk hari ini
  const received = { cash: 0, qris: 0, transfer: 0 };
  let deposits = 0;
  for (const r of valid) {
    const dp = Number(r.order?.deposit ?? 0);
    deposits += dp;
    received[r.payment_method] += Number(r.total) - dp;
  }
  res.json({
    data: {
      date: today,
      total: valid.reduce((s, r) => s + Number(r.total), 0),
      transactions: valid.length,
      received,
      deposits_used: deposits,
      deposits_new: newDeposits,
      voided: rows.length - valid.length,
      stock_warnings: valid.filter((r) => r.stock_warning).length,
    },
  });
});

salesRouter.get('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const sale = unwrap(
    await supabaseAdmin
      .from('sales')
      .select(
        'id, channel, total, payment_method, cash_received, customer_name, stock_warning, special_order_id, created_by, voided_at, void_reason, created_at, sale_items(id, qty, price, product:products(id, sku, name, unit))',
      )
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .single(),
    'Transaksi tidak ditemukan.',
  );
  const { created_by, ...rest } = sale;
  const { data: cashier } = created_by
    ? await supabaseAdmin
        .from('profiles')
        .select('full_name')
        .eq('id', created_by)
        .eq('business_id', req.auth!.businessId)
        .maybeSingle()
    : { data: null };
  const isToday = businessToday(new Date(sale.created_at)) === businessToday();
  res.json({
    data: {
      ...rest,
      cashier_name: cashier?.full_name ?? null,
      // Petunjuk untuk UI; aturan yang berlaku tetap diperiksa fungsi SQL void_sale
      can_void:
        !sale.voided_at &&
        isToday &&
        (req.auth!.role === 'owner' || created_by === req.auth!.userId),
    },
  });
});

const saleInput = z
  .object({
    channel: z.enum(['offline', 'whatsapp', 'online']).default('offline'),
    payment_method: z.enum(['cash', 'qris', 'transfer']),
    cash_received: z.number().min(0).max(1_000_000_000).nullable().optional(),
    customer_name: z.string().trim().max(80).nullable().optional(),
    /** Total yang dilihat kasir. Order ditolak bila harga di server sudah berbeda. */
    expected_total: z.number().min(0),
    /** Dibuat sekali per order di perangkat kasir, dipakai ulang saat mencoba lagi. */
    client_request_id: uuid,
    items: z
      .array(
        z
          .object({ product_id: uuid, qty: z.number().int().min(1, 'minimal 1').max(1000) })
          .strict(),
      )
      .min(1, 'pilih minimal satu produk')
      .max(50),
  })
  .strict();

// POST /api/sales — simpan order kasir (owner & staff). Harga & stok diproses atomik di database.
salesRouter.post('/', async (req, res) => {
  const input = parse(saleInput, req.body);
  const auth = req.auth!;
  const repeated = await alreadySaved('sales', auth.businessId, input.client_request_id);
  const saleId = unwrap(
    await supabaseAdmin.rpc('create_sale', {
      p_business_id: auth.businessId,
      p_user_id: auth.userId,
      p_channel: input.channel,
      p_items: input.items,
      p_payment_method: input.payment_method,
      p_cash_received: input.cash_received ?? null,
      p_customer_name: input.customer_name ?? null,
      p_expected_total: input.expected_total,
      p_client_request_id: input.client_request_id,
    }),
  );
  const sale = unwrap(
    await supabaseAdmin
      .from('sales')
      .select('id, total, channel, payment_method, cash_received, stock_warning, created_at')
      .eq('id', saleId)
      .single(),
  );
  if (!repeated)
    await audit(auth, 'sale.create', {
      sale_id: saleId,
      total: Number(sale.total),
      item_count: input.items.length,
      channel: input.channel,
      payment_method: input.payment_method,
    });
  res.status(201).json({ data: sale });
});

// POST /api/sales/:id/void — batalkan order salah (hari yang sama, alasan wajib, tercatat di log)
salesRouter.post('/:id/void', async (req, res) => {
  const auth = req.auth!;
  const { id } = parse(idParam, req.params);
  const { reason } = parse(
    z.object({ reason: z.string().trim().min(5, 'alasan minimal 5 karakter').max(300) }).strict(),
    req.body,
  );
  const total = unwrap(
    await supabaseAdmin.rpc('void_sale', {
      p_business_id: auth.businessId,
      p_user_id: auth.userId,
      p_is_owner: auth.role === 'owner',
      p_sale_id: id,
      p_reason: reason,
    }),
  );
  await audit(auth, 'sale.void', { sale_id: id, total: Number(total), note: reason });
  res.json({ data: { id } });
});
