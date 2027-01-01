import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { unwrap } from '../lib/db.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse } from '../lib/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const purchaseOrdersRouter = Router();
purchaseOrdersRouter.use(requireAuth);

// PO dibuat oleh agent sebagai draf dan dikirim hanya setelah owner menyetujui (F7–F8).
purchaseOrdersRouter.get('/', async (req, res) => {
  const rows = unwrap(
    await supabaseAdmin
      .from('purchase_orders')
      .select(
        'id, status, total, note, sent_at, created_at, created_by_agent_run, supplier:suppliers(id, name, is_local), po_items(count)',
      )
      .eq('business_id', req.auth!.businessId)
      .order('created_at', { ascending: false })
      .limit(100),
  );
  res.json({
    data: rows.map(({ po_items, ...po }) => ({ ...po, item_count: po_items?.[0]?.count ?? 0 })),
  });
});

purchaseOrdersRouter.get('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const po = unwrap(
    await supabaseAdmin
      .from('purchase_orders')
      .select(
        'id, status, total, note, sent_at, created_at, supplier:suppliers(id, name, email, is_local), po_items(id, qty, unit_cost, product:products(id, sku, name, unit))',
      )
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .single(),
    'PO tidak ditemukan.',
  );
  res.json({ data: po });
});

// POST /api/purchase-orders/:id/receive — barang dari PO terkirim sudah datang (owner & staff).
// Fungsi SQL-nya atomik: hanya 'sent' → 'received', jadi stok tidak bisa bertambah dua kali.
purchaseOrdersRouter.post('/:id/receive', requireRole('owner', 'staff'), async (req, res) => {
  const auth = req.auth!;
  const { id } = parse(idParam, req.params);
  const products = unwrap(
    await supabaseAdmin.rpc('receive_purchase_order', {
      p_business_id: auth.businessId,
      p_user_id: auth.userId,
      p_po_id: id,
    }),
  );
  await audit(auth, 'po.received', { po_id: id, products });
  res.json({ data: { po_id: id, status: 'received', products } });
});
