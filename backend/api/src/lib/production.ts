import { addDays, businessToday } from './dates.js';
import { unwrap } from './db.js';
import { HttpError } from './http.js';
import {
  computePlan,
  nextProductionDay,
  PlanError,
  type DayRow,
  type PlanOrder,
  type PlanProduct,
  type PlanRequest,
} from './planner.js';
import { supabaseAdmin } from './supabase.js';

export interface BusinessSettings {
  closed_weekdays: number[];
  plan_deadline: string;
}

export async function loadSettings(businessId: string): Promise<BusinessSettings> {
  return unwrap(
    await supabaseAdmin
      .from('businesses')
      .select('closed_weekdays, plan_deadline')
      .eq('id', businessId)
      .single(),
  ) as BusinessSettings;
}

export async function loadOrders(businessId: string, from: string, to: string) {
  const rows = unwrap(
    await supabaseAdmin
      .from('special_orders')
      .select(
        'id, title, customer_name, due_date, due_time, box_count, updated_at, items:special_order_items(product_id, qty)',
      )
      .eq('business_id', businessId)
      .eq('status', 'confirmed')
      .gte('due_date', from)
      .lte('due_date', to)
      .order('due_date')
      .order('due_time'),
  );
  return rows as unknown as (PlanOrder & { updated_at: string })[];
}

export async function producedProducts(businessId: string) {
  const rows = unwrap(
    await supabaseAdmin
      .from('products')
      .select('id, name, category, unit, cost, stock')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .eq('is_produced', true)
      .order('category')
      .order('name'),
  );
  return rows.map((p) => ({ ...p, cost: Number(p.cost) })) as PlanProduct[];
}

export const productionDaily = async (businessId: string, from: string, to: string) =>
  unwrap(
    await supabaseAdmin.rpc('production_daily', {
      p_business_id: businessId,
      p_from: from,
      p_to: to,
    }),
  ) as DayRow[];

export async function unclosedDay(businessId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.rpc('unclosed_day', { p_business_id: businessId });
  if (error) throw error;
  return (data as string | null) ?? null;
}

/** Tanggal produksi berikutnya (hari buka berikutnya, atau hari tutup yang punya pesanan). */
export async function nextTarget(businessId: string, settings?: BusinessSettings) {
  const today = businessToday();
  const [s, orders] = await Promise.all([
    settings ?? loadSettings(businessId),
    loadOrders(businessId, addDays(today, 1), addDays(today, 14)),
  ]);
  return nextProductionDay(
    today,
    s.closed_weekdays,
    orders.map((o) => o.due_date),
  );
}

/** Susun saran produksi dari data terkini. Dipakai tool agent dan form rencana manual: angkanya sama. */
export async function buildPlan(businessId: string, target?: string, request?: PlanRequest) {
  const today = businessToday();
  const settings = await loadSettings(businessId);
  const date = target ?? (await nextTarget(businessId, settings));
  if (date > addDays(today, 14))
    throw new HttpError(400, 'Rencana produksi paling jauh 14 hari ke depan.');
  const [products, rows, closing, orders] = await Promise.all([
    producedProducts(businessId),
    productionDaily(businessId, addDays(today, -28), today),
    supabaseAdmin
      .from('daily_closings')
      .select('closing_date')
      .eq('business_id', businessId)
      .lt('closing_date', date)
      .order('closing_date', { ascending: false })
      .limit(1),
    loadOrders(businessId, date, date),
  ]);
  try {
    return computePlan({
      today,
      target: date,
      closedWeekdays: settings.closed_weekdays,
      products,
      rows,
      lastClosing: unwrap(closing)[0]?.closing_date ?? null,
      orders,
      request,
    });
  } catch (e) {
    if (e instanceof PlanError) throw new HttpError(400, e.message);
    throw e;
  }
}

/** Tandai permintaan persetujuan yang lewat batas waktu sebelum data dibaca atau diputuskan. */
export async function expirePending(businessId: string) {
  const { error } = await supabaseAdmin.rpc('expire_pending_actions', {
    p_business_id: businessId,
  });
  if (error) throw error;
}

/** True bila ada pesanan untuk tanggal itu yang dibuat/diubah/dibatalkan setelah `since`. */
export async function ordersChangedSince(businessId: string, date: string, since: string) {
  const rows = unwrap(
    await supabaseAdmin
      .from('special_orders')
      .select('id')
      .eq('business_id', businessId)
      .eq('due_date', date)
      .neq('status', 'completed')
      .gt('updated_at', since)
      .limit(1),
  );
  return rows.length > 0;
}
