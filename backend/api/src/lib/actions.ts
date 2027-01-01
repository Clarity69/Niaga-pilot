import { config } from '../config.js';
import type { AuthContext } from '../middleware/auth.js';
import { unwrap } from './db.js';
import { HttpError } from './http.js';
import { supabaseAdmin } from './supabase.js';

/**
 * Eksekusi aksi kritis SETELAH disetujui owner (dipanggil hanya dari POST /api/approvals/:id/approve).
 * Setiap eksekutor memeriksa ulang kondisi data saat ini (bukan hanya payload lama) dan
 * mengembalikan ringkasan hasil. Kesalahan dilempar sebagai ActionError dengan pesan manusiawi.
 */
export class ActionError extends Error {}

export interface PendingAction {
  id: string;
  run_id: string | null;
  business_id: string;
  action_type:
    'approve_production_plan' | 'send_po' | 'apply_promo' | 'update_price' | 'adjust_stock';
  payload: Record<string, unknown>;
  reason_from_agent: string;
}

type Result = Record<string, unknown>;

/** URL webhook contoh (mis. "https://webhook.site/your-id") dianggap belum diisi. */
function usableUrl(url: string | null | undefined): string | null {
  if (!url || url.includes('your-')) return null;
  return url;
}

async function sendPo(a: PendingAction, auth: AuthContext): Promise<Result> {
  const poId = String(a.payload.po_id);
  const po = unwrap(
    await supabaseAdmin
      .from('purchase_orders')
      .select(
        'id, status, total, note, created_at, supplier:suppliers(id, name, contact, email, webhook_url), po_items(qty, unit_cost, product:products(sku, name, unit))',
      )
      .eq('id', poId)
      .eq('business_id', a.business_id)
      .maybeSingle(),
    'PO tidak ditemukan.',
  );
  if (po.status !== 'pending_approval')
    throw new ActionError(`PO berstatus "${po.status}", tidak dapat dikirim.`);
  const supplier = po.supplier as unknown as {
    id: string;
    name: string;
    contact: string | null;
    email: string | null;
    webhook_url: string | null;
  };
  const target = usableUrl(supplier.webhook_url) ?? usableUrl(config.SUPPLIER_WEBHOOK_DEFAULT);
  if (!target) {
    throw new ActionError(
      `Supplier ${supplier.name} belum punya webhook dan SUPPLIER_WEBHOOK_DEFAULT belum diisi.`,
    );
  }
  const business = unwrap(
    await supabaseAdmin.from('businesses').select('name, city').eq('id', a.business_id).single(),
  );
  const sentAt = new Date().toISOString();
  const body = {
    event: 'purchase_order.sent',
    po_id: po.id,
    sent_at: sentAt,
    buyer: { name: business.name, city: business.city, approved_by: auth.fullName },
    supplier: { name: supplier.name, contact: supplier.contact, email: supplier.email },
    items: (
      po.po_items as unknown as {
        qty: number;
        unit_cost: number;
        product: { sku: string; name: string; unit: string };
      }[]
    ).map((i) => ({
      sku: i.product.sku,
      name: i.product.name,
      unit: i.product.unit,
      qty: i.qty,
      unit_cost: Number(i.unit_cost),
    })),
    total: Number(po.total),
    note: po.note,
  };

  let status: number;
  try {
    const res = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'NiagaPilot/1.0' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      redirect: 'error',
    });
    status = res.status;
  } catch {
    throw new ActionError(`Webhook supplier ${supplier.name} tidak dapat dihubungi.`);
  }
  if (status < 200 || status >= 300)
    throw new ActionError(`Webhook supplier menolak PO (HTTP ${status}).`);

  unwrap(
    await supabaseAdmin
      .from('purchase_orders')
      .update({ status: 'sent', sent_at: sentAt })
      .eq('id', po.id)
      .eq('status', 'pending_approval')
      .select('id'),
  );
  // Host saja yang dicatat (path webhook bisa berisi token pribadi).
  return {
    po_id: po.id,
    sent_to: supplier.name,
    webhook_host: new URL(target).host,
    http_status: status,
    total: Number(po.total),
    sent_at: sentAt,
  };
}

async function applyPromo(a: PendingAction): Promise<Result> {
  const promoId = String(a.payload.promo_id);
  const promo = unwrap(
    await supabaseAdmin
      .from('promotions')
      .select(
        'id, status, discount_pct, start_at, end_at, product:products(name, price, cost, is_active)',
      )
      .eq('id', promoId)
      .eq('business_id', a.business_id)
      .maybeSingle(),
    'Promo tidak ditemukan.',
  );
  if (promo.status !== 'pending_approval')
    throw new ActionError(`Promo berstatus "${promo.status}", tidak dapat diterapkan.`);
  const p = promo.product as unknown as {
    name: string;
    price: number;
    cost: number;
    is_active: boolean;
  };
  if (!p.is_active) throw new ActionError(`Produk ${p.name} sudah nonaktif.`);
  const discounted = Math.round(Number(p.price) * (1 - Number(promo.discount_pct) / 100));
  if (discounted < Number(p.cost))
    throw new ActionError(`Harga produk berubah; diskon kini membuat harga di bawah modal.`);
  // Periode promo dihitung mulai saat disetujui, dengan durasi yang sama seperti draf.
  const durationMs = Date.parse(promo.end_at) - Date.parse(promo.start_at);
  const start = new Date();
  const end = new Date(start.getTime() + durationMs);
  unwrap(
    await supabaseAdmin
      .from('promotions')
      .update({ status: 'active', start_at: start.toISOString(), end_at: end.toISOString() })
      .eq('id', promo.id)
      .eq('status', 'pending_approval')
      .select('id'),
  );
  return {
    promo_id: promo.id,
    product: p.name,
    discount_pct: Number(promo.discount_pct),
    discounted_price: discounted,
    start_at: start.toISOString(),
    end_at: end.toISOString(),
  };
}

async function updatePrice(a: PendingAction): Promise<Result> {
  const productId = String(a.payload.product_id);
  const oldPrice = Number(a.payload.old_price);
  const newPrice = Number(a.payload.new_price);
  const p = unwrap(
    await supabaseAdmin
      .from('products')
      .select('id, name, price, cost, is_active')
      .eq('id', productId)
      .eq('business_id', a.business_id)
      .maybeSingle(),
    'Produk tidak ditemukan.',
  );
  if (!p.is_active) throw new ActionError(`Produk ${p.name} sudah nonaktif.`);
  // Cegah menimpa perubahan harga manual yang terjadi setelah agent mengusulkan.
  if (Number(p.price) !== oldPrice) {
    throw new ActionError(
      `Harga ${p.name} sudah berubah menjadi Rp${Number(p.price)} sejak diusulkan; usulan dibatalkan.`,
    );
  }
  if (newPrice < Number(p.cost)) throw new ActionError('Harga baru di bawah modal.');
  const updated = unwrap(
    await supabaseAdmin
      .from('products')
      .update({ price: newPrice })
      .eq('id', p.id)
      .eq('price', oldPrice)
      .select('id'),
  );
  if (updated.length === 0) throw new ActionError('Harga berubah bersamaan; coba lagi.');
  return { product_id: p.id, product: p.name, old_price: oldPrice, new_price: newPrice };
}

async function adjustStock(a: PendingAction, auth: AuthContext): Promise<Result> {
  const productId = String(a.payload.product_id);
  const newStock = Number(a.payload.new_stock);
  const { data, error } = await supabaseAdmin.rpc('record_stock_movement', {
    p_business_id: a.business_id,
    p_user_id: auth.userId,
    p_product_id: productId,
    p_type: 'adjust',
    p_qty: newStock,
    p_note: `Koreksi stok disetujui (usulan agent): ${a.reason_from_agent}`.slice(0, 500),
  });
  if (error)
    throw new ActionError(error.code === 'P0001' ? error.message : 'Gagal mencatat koreksi stok.');
  return {
    product_id: productId,
    product: a.payload.name,
    new_stock: data ?? newStock,
    previous_stock: a.payload.current_stock,
  };
}

/** Jumlah akhir per product_id, sudah divalidasi di rute persetujuan. */
export type FinalQuantities = Record<string, number>;

async function approvePlan(
  a: PendingAction,
  auth: AuthContext,
  final: FinalQuantities,
): Promise<Result> {
  const { data, error } = await supabaseAdmin.rpc('approve_production_plan', {
    p_business_id: a.business_id,
    p_user_id: auth.userId,
    p_plan_id: String(a.payload.plan_id),
    p_final: final,
  });
  if (error) {
    if (error.code === 'P0001') throw new ActionError(error.message);
    throw error;
  }
  return data as Result;
}

export async function executeAction(
  a: PendingAction,
  auth: AuthContext,
  final: FinalQuantities = {},
): Promise<Result> {
  switch (a.action_type) {
    case 'approve_production_plan':
      return approvePlan(a, auth, final);
    case 'send_po':
      return sendPo(a, auth);
    case 'apply_promo':
      return applyPromo(a);
    case 'update_price':
      return updatePrice(a);
    case 'adjust_stock':
      return adjustStock(a, auth);
    default:
      throw new HttpError(400, 'Jenis aksi tidak dikenal.');
  }
}

/** Saat ditolak/gagal: kembalikan objek terkait agar tidak menggantung di "pending_approval". */
export async function releaseTarget(a: PendingAction, status: 'rejected' | 'draft') {
  if (a.action_type === 'approve_production_plan') {
    await supabaseAdmin
      .from('production_plans')
      .update({ status })
      .eq('id', String(a.payload.plan_id))
      .eq('status', 'pending_approval');
  } else if (a.action_type === 'send_po') {
    await supabaseAdmin
      .from('purchase_orders')
      .update({ status })
      .eq('id', String(a.payload.po_id))
      .eq('status', 'pending_approval');
  } else if (a.action_type === 'apply_promo') {
    await supabaseAdmin
      .from('promotions')
      .update({ status })
      .eq('id', String(a.payload.promo_id))
      .eq('status', 'pending_approval');
  }
}
