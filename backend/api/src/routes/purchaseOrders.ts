import { Router } from 'express';
import { unwrap } from '../lib/db.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';

export const purchaseOrdersRouter = Router();
purchaseOrdersRouter.use(requireAuth);

// Daftar PO (baca saja). PO dibuat oleh agent sebagai draf dan dikirim hanya setelah owner menyetujui (F7–F8).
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
