import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { unwrap } from '../lib/db.js';
import { HttpError } from '../lib/http.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse } from '../lib/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const suppliersRouter = Router();
suppliersRouter.use(requireAuth);

const FIELDS = 'id, name, contact, email, webhook_url, is_local, created_at, products(count)';

const supplierInput = z.object({
  name: z.string().trim().min(2, 'minimal 2 karakter').max(120),
  contact: z.string().trim().max(60).nullable().optional(),
  email: z.email('format email tidak valid').nullable().optional(),
  webhook_url: z
    .url('harus berupa URL')
    .startsWith('https://', 'harus diawali https://')
    .nullable()
    .optional(),
  is_local: z.boolean().default(false),
});

type SupplierRow = { products?: { count: number }[] } & Record<string, unknown>;
const withCount = ({ products, ...s }: SupplierRow) => ({
  ...s,
  product_count: products?.[0]?.count ?? 0,
});

suppliersRouter.get('/', async (req, res) => {
  const rows = unwrap(
    await supabaseAdmin
      .from('suppliers')
      .select(FIELDS)
      .eq('business_id', req.auth!.businessId)
      .order('name'),
  );
  res.json({ data: rows.map(withCount) });
});

// Kelola supplier: owner saja (webhook supplier menerima PO sungguhan).
suppliersRouter.post('/', requireRole('owner'), async (req, res) => {
  const input = parse(supplierInput, req.body);
  const supplier = unwrap(
    await supabaseAdmin
      .from('suppliers')
      .insert({ ...input, business_id: req.auth!.businessId })
      .select(FIELDS)
      .single(),
  );
  await audit(req.auth!, 'supplier.create', { supplier_id: supplier.id, name: input.name });
  res.status(201).json({ data: withCount(supplier) });
});

suppliersRouter.patch('/:id', requireRole('owner'), async (req, res) => {
  const { id } = parse(idParam, req.params);
  const input = parse(supplierInput.partial().strict(), req.body);
  if (Object.keys(input).length === 0)
    throw new HttpError(400, 'Tidak ada perubahan yang dikirim.');
  const supplier = unwrap(
    await supabaseAdmin
      .from('suppliers')
      .update(input)
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .select(FIELDS)
      .single(),
    'Supplier tidak ditemukan.',
  );
  await audit(req.auth!, 'supplier.update', { supplier_id: id, changes: input });
  res.json({ data: withCount(supplier) });
});

suppliersRouter.delete('/:id', requireRole('owner'), async (req, res) => {
  const { id } = parse(idParam, req.params);
  const supplier = unwrap(
    await supabaseAdmin
      .from('suppliers')
      .delete()
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .select('id, name')
      .single(),
    'Supplier tidak ditemukan.',
  );
  await audit(req.auth!, 'supplier.delete', { supplier_id: id, name: supplier.name });
  res.json({ data: supplier });
});
