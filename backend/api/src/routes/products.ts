import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { searchTerm, unwrap } from '../lib/db.js';
import { HttpError } from '../lib/http.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse, uuid } from '../lib/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const productsRouter = Router();
productsRouter.use(requireAuth);

const PRODUCT_FIELDS =
  'id, sku, name, category, price, cost, stock, min_stock, unit, is_active, is_raw_material, is_produced, supplier_id, updated_at, supplier:suppliers(id, name, is_local)';

const MAX_MONEY = 1_000_000_000;
export const productFields = z.object({
  sku: z.string().trim().min(1, 'wajib diisi').max(30),
  name: z.string().trim().min(2, 'minimal 2 karakter').max(120),
  category: z.string().trim().min(1, 'wajib diisi').max(60),
  price: z.number().nonnegative('tidak boleh negatif').max(MAX_MONEY),
  cost: z.number().nonnegative('tidak boleh negatif').max(MAX_MONEY),
  min_stock: z.number().int().nonnegative().max(1_000_000),
  unit: z.string().trim().min(1).max(20),
  supplier_id: uuid.nullable().optional(),
  // Bahan baku (mis. es batu): dibeli & dipantau stoknya, tidak dijual
  is_raw_material: z.boolean().optional(),
  // Dibuat sendiri setiap hari (arem-arem, kue): stok lewat produksi & tutup hari
  is_produced: z.boolean().optional(),
});
// Nilai bawaan hanya untuk produk baru. Pada perubahan sebagian, kolom yang tidak dikirim harus dibiarkan:
// zod tetap mengisi default walau kolomnya opsional, sehingga satuan "botol" bisa berubah menjadi "pcs".
const productCreate = productFields.extend({ unit: productFields.shape.unit.default('pcs') });
export const productPatch = productFields
  .partial()
  .extend({ is_active: z.boolean().optional() })
  .strict();

/** Pastikan supplier milik usaha yang sama (service role bypass RLS, jadi wajib dicek manual). */
async function assertSupplier(businessId: string, supplierId: string | null | undefined) {
  if (!supplierId) return;
  const { data } = await supabaseAdmin
    .from('suppliers')
    .select('id')
    .eq('id', supplierId)
    .eq('business_id', businessId)
    .maybeSingle();
  if (!data) throw new HttpError(400, 'Supplier tidak ditemukan.');
}

function assertKind(p: { is_raw_material?: boolean; is_produced?: boolean }) {
  if (p.is_raw_material && p.is_produced)
    throw new HttpError(400, 'Produk tidak bisa sekaligus bahan baku dan buatan sendiri.');
}

/**
 * Produk yang masih ada di pesanan aktif tidak boleh dinonaktifkan atau berhenti dihitung sebagai buatan
 * sendiri: isinya akan hilang dari rencana produksi tanpa ada yang tahu.
 */
async function assertNotOrdered(businessId: string, productId: string) {
  const rows = unwrap(
    await supabaseAdmin
      .from('special_order_items')
      .select('order:special_orders!inner(title, customer_name, status)')
      .eq('business_id', businessId)
      .eq('product_id', productId)
      .eq('order.status', 'confirmed')
      .limit(1),
  );
  const order = rows[0]?.order as unknown as { title: string; customer_name: string } | undefined;
  if (order)
    throw new HttpError(
      409,
      `Produk ini masih ada di pesanan aktif "${order.title}" atas nama ${order.customer_name}. Ubah atau selesaikan pesanannya dulu.`,
    );
}

// GET /api/products?q=&category=&status=all|active|inactive|critical&kind=all|menu|raw
productsRouter.get('/', async (req, res) => {
  const {
    category,
    status = 'active',
    kind = 'all',
  } = req.query as Record<string, string | undefined>;
  let query = supabaseAdmin
    .from('products')
    .select(PRODUCT_FIELDS)
    .eq('business_id', req.auth!.businessId)
    .order('name')
    .limit(500);

  const q = searchTerm(req.query.q);
  if (q) query = query.or(`name.ilike.%${q}%,sku.ilike.%${q}%`);
  if (category) query = query.eq('category', category);
  if (status === 'active' || status === 'critical') query = query.eq('is_active', true);
  if (status === 'inactive') query = query.eq('is_active', false);
  if (kind === 'menu') query = query.eq('is_raw_material', false);
  if (kind === 'raw') query = query.eq('is_raw_material', true);

  let rows = unwrap(await query);
  // Filter "stok kritis" membandingkan dua kolom (stock ≤ min_stock), dilakukan di sini.
  if (status === 'critical') rows = rows.filter((p) => !p.is_produced && p.stock <= p.min_stock);
  // Harga yang dipakai kasir (sama dengan effective_price di SQL): harga normal dikurangi promo aktif
  const now = new Date().toISOString();
  const promos = unwrap(
    await supabaseAdmin
      .from('promotions')
      .select('product_id, discount_pct')
      .eq('business_id', req.auth!.businessId)
      .eq('status', 'active')
      .lte('start_at', now)
      .gte('end_at', now),
  );
  const discount = new Map<string, number>();
  for (const p of promos)
    discount.set(p.product_id, Math.max(discount.get(p.product_id) ?? 0, Number(p.discount_pct)));
  res.json({
    data: rows.map((p) => ({
      ...p,
      sale_price: discount.has(p.id)
        ? Math.round(Number(p.price) * (1 - discount.get(p.id)! / 100))
        : Number(p.price),
    })),
  });
});

productsRouter.get('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const product = unwrap(
    await supabaseAdmin
      .from('products')
      .select(PRODUCT_FIELDS)
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .single(),
    'Produk tidak ditemukan.',
  );
  res.json({ data: product });
});

// Riwayat mutasi stok satu produk (terbaru dulu)
productsRouter.get('/:id/movements', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const rows = unwrap(
    await supabaseAdmin
      .from('stock_movements')
      .select('id, type, qty, note, created_at, created_by')
      .eq('product_id', id)
      .eq('business_id', req.auth!.businessId)
      .order('created_at', { ascending: false })
      .limit(limit),
  );
  res.json({ data: rows });
});

// Tambah produk (owner). Stok awal 0; stok diisi lewat mutasi "masuk" agar tercatat riwayatnya.
productsRouter.post('/', requireRole('owner'), async (req, res) => {
  const input = parse(productCreate, req.body);
  assertKind(input);
  await assertSupplier(req.auth!.businessId, input.supplier_id);
  const product = unwrap(
    await supabaseAdmin
      .from('products')
      .insert({ ...input, business_id: req.auth!.businessId, stock: 0 })
      .select(PRODUCT_FIELDS)
      .single(),
  );
  await audit(req.auth!, 'product.create', {
    product_id: product.id,
    sku: product.sku,
    name: product.name,
  });
  res.status(201).json({ data: product });
});

// Ubah produk (owner). Stok TIDAK bisa diubah di sini — gunakan mutasi stok.
productsRouter.patch('/:id', requireRole('owner'), async (req, res) => {
  const { id } = parse(idParam, req.params);
  const input = parse(productPatch, req.body);
  if (Object.keys(input).length === 0)
    throw new HttpError(400, 'Tidak ada perubahan yang dikirim.');
  await assertSupplier(req.auth!.businessId, input.supplier_id);

  const before = unwrap(
    await supabaseAdmin
      .from('products')
      .select('price, name, is_raw_material, is_produced')
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .single(),
    'Produk tidak ditemukan.',
  );
  assertKind({ ...before, ...input });
  if (input.is_active === false || (before.is_produced && input.is_produced === false))
    await assertNotOrdered(req.auth!.businessId, id);
  const product = unwrap(
    await supabaseAdmin
      .from('products')
      .update(input)
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .select(PRODUCT_FIELDS)
      .single(),
    'Produk tidak ditemukan.',
  );
  await audit(req.auth!, 'product.update', {
    product_id: id,
    name: product.name,
    changes: input,
    ...(input.price !== undefined && input.price !== Number(before.price)
      ? { old_price: Number(before.price) }
      : {}),
  });
  res.json({ data: product });
});

// Nonaktifkan produk (owner). Tidak dihapus permanen karena dipakai di riwayat penjualan.
productsRouter.delete('/:id', requireRole('owner'), async (req, res) => {
  const { id } = parse(idParam, req.params);
  await assertNotOrdered(req.auth!.businessId, id);
  const product = unwrap(
    await supabaseAdmin
      .from('products')
      .update({ is_active: false })
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .select('id, name')
      .single(),
    'Produk tidak ditemukan.',
  );
  await audit(req.auth!, 'product.deactivate', { product_id: id, name: product.name });
  res.json({ data: product });
});
