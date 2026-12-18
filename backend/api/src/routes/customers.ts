import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { searchTerm, unwrap } from '../lib/db.js';
import { HttpError } from '../lib/http.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse } from '../lib/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const customersRouter = Router();
customersRouter.use(requireAuth);

const FIELDS = 'id, name, phone, area, lat, lng, created_at';

const customerInput = z.object({
  name: z.string().trim().min(2, 'minimal 2 karakter').max(120),
  phone: z.string().trim().max(30).nullable().optional(),
  area: z.string().trim().max(60).nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(500).default(20),
});

// GET /api/customers?q=&page=&page_size=
customersRouter.get('/', async (req, res) => {
  const p = parse(listQuery, req.query);
  let query = supabaseAdmin
    .from('customers')
    .select(FIELDS, { count: 'exact' })
    .eq('business_id', req.auth!.businessId)
    .order('name')
    .range((p.page - 1) * p.page_size, p.page * p.page_size - 1);
  const q = searchTerm(req.query.q);
  if (q) query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%,area.ilike.%${q}%`);
  const { data, count, error } = await query;
  if (error) throw error;
  res.json({ data, total: count ?? 0, page: p.page, page_size: p.page_size });
});

// Tambah & ubah pelanggan: owner & staff (staff mencatat pesanan WhatsApp pelanggan baru).
customersRouter.post('/', async (req, res) => {
  const input = parse(customerInput, req.body);
  const customer = unwrap(
    await supabaseAdmin
      .from('customers')
      .insert({ ...input, business_id: req.auth!.businessId })
      .select(FIELDS)
      .single(),
  );
  await audit(req.auth!, 'customer.create', { customer_id: customer.id, name: customer.name });
  res.status(201).json({ data: customer });
});

customersRouter.patch('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const input = parse(customerInput.partial().strict(), req.body);
  if (Object.keys(input).length === 0)
    throw new HttpError(400, 'Tidak ada perubahan yang dikirim.');
  const customer = unwrap(
    await supabaseAdmin
      .from('customers')
      .update(input)
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .select(FIELDS)
      .single(),
    'Pelanggan tidak ditemukan.',
  );
  await audit(req.auth!, 'customer.update', { customer_id: id, changes: input });
  res.json({ data: customer });
});

// Hapus pelanggan (owner). Riwayat penjualannya tetap ada tanpa nama pelanggan.
customersRouter.delete('/:id', requireRole('owner'), async (req, res) => {
  const { id } = parse(idParam, req.params);
  const customer = unwrap(
    await supabaseAdmin
      .from('customers')
      .delete()
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .select('id, name')
      .single(),
    'Pelanggan tidak ditemukan.',
  );
  await audit(req.auth!, 'customer.delete', { customer_id: id, name: customer.name });
  res.json({ data: customer });
});
