import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { unwrap } from '../lib/db.js';
import { HttpError } from '../lib/http.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse, uuid } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';

export const stockMovementsRouter = Router();
stockMovementsRouter.use(requireAuth);

const movementInput = z.object({
  product_id: uuid,
  type: z.enum(['in', 'out', 'adjust']),
  // in/out: jumlah; adjust: stok hasil hitung fisik
  qty: z.number().int().min(0).max(100000),
  note: z.string().trim().max(200).optional(),
});

// POST /api/stock-movements — stok masuk/keluar (owner & staff), koreksi/adjust (owner saja).
stockMovementsRouter.post('/', async (req, res) => {
  const input = parse(movementInput, req.body);
  if (input.type === 'adjust' && req.auth!.role !== 'owner') {
    throw new HttpError(403, 'Koreksi stok hanya dapat dilakukan oleh pemilik usaha.');
  }
  if (input.type === 'adjust' && !input.note) {
    throw new HttpError(400, 'Koreksi stok wajib disertai alasan.');
  }

  // Produk buatan harian punya jalurnya sendiri, supaya angka jadi/sisa/terbuang tidak terpecah di dua tempat.
  const { data: product } = await supabaseAdmin
    .from('products')
    .select('is_produced')
    .eq('id', input.product_id)
    .eq('business_id', req.auth!.businessId)
    .maybeSingle();
  if (product?.is_produced)
    throw new HttpError(
      400,
      'Produk ini dibuat sendiri. Catat jumlah jadi dan sisanya di menu Produksi & Sisa.',
    );

  const defaultNote = { in: 'Stok masuk', out: 'Stok keluar', adjust: 'Koreksi stok' }[input.type];
  const newStock = unwrap(
    await supabaseAdmin.rpc('record_stock_movement', {
      p_business_id: req.auth!.businessId,
      p_user_id: req.auth!.userId,
      p_product_id: input.product_id,
      p_type: input.type,
      p_qty: input.qty,
      p_note: input.note || defaultNote,
    }),
  );
  await audit(req.auth!, `stock.${input.type}`, {
    product_id: input.product_id,
    qty: input.qty,
    note: input.note,
    new_stock: newStock,
  });
  res.status(201).json({ data: { product_id: input.product_id, stock: newStock } });
});
