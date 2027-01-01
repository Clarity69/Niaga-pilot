import { Router } from 'express';
import { z } from 'zod';
import { auditAgent } from '../../lib/audit.js';
import { businessToday, dateStr } from '../../lib/dates.js';
import { unwrap } from '../../lib/db.js';
import type { PlanResult } from '../../lib/planner.js';
import { buildPlan } from '../../lib/production.js';
import { supabaseAdmin } from '../../lib/supabase.js';
import { parse, uuid } from '../../lib/validate.js';

/** Alur inti agent: konteks produksi → draf rencana → permintaan persetujuan pemilik. */
export const productionInternal = Router();

/** Bentuk ringkas untuk LLM: cukup untuk menjelaskan angka, tanpa data yang tidak perlu. */
const planForAgent = (p: PlanResult) => ({
  target_date: p.target_date,
  target_text: p.target_text,
  today: businessToday(),
  total: p.total,
  total_cost: p.total_cost,
  recorded_orders: p.orders,
  extra_orders: p.extra_orders,
  warnings: p.warnings,
  products: p.items.map(({ basis, ...i }) => ({
    ...i,
    sold_range:
      basis.min_sold === null
        ? null
        : `${basis.min_sold}–${basis.max_sold} per hari (${basis.days_used} hari buka)`,
    soldout_days: basis.soldout_days,
    adjustments: basis.adjustments,
  })),
});

// Saran awal: penjualan, pesanan tercatat, dan sisa sudah digabung server
productionInternal.get('/production-context', async (req, res) => {
  const q = parse(z.object({ target_date: dateStr.optional() }), req.query);
  res.json(planForAgent(await buildPlan(req.internal!.businessId, q.target_date)));
});

const planRequest = z
  .object({
    target_date: dateStr,
    extra_orders: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(80),
            box_count: z.number().int().min(1).max(2000).optional(),
            pieces_per_box: z.number().int().min(1).max(50).optional(),
            total_pieces: z.number().int().min(1).max(5000).optional(),
            product_ids: z.array(uuid).min(1).max(30),
            not_duplicate: z.boolean().optional(),
          })
          .strict(),
      )
      .max(10)
      .optional(),
    constraints: z
      .array(
        z
          .object({
            product_id: uuid,
            action: z.enum(['exclude', 'min', 'max', 'set']),
            qty: z.number().int().min(0).max(5000).optional(),
            reason: z.string().trim().max(200).optional(),
          })
          .strict(),
      )
      .max(50)
      .optional(),
    max_total: z.number().int().min(1).max(100_000).optional(),
    max_cost: z.number().min(1).max(1_000_000_000).optional(),
    use_leftover: z.boolean().optional(),
  })
  .strict();

// Draf rencana: agent mengirim maksud pemilik (pesanan, batasan), angka dihitung server
productionInternal.post('/production-plans', async (req, res) => {
  const { businessId, runId } = req.internal!;
  const { target_date, ...request } = parse(planRequest, req.body);
  const plan = await buildPlan(businessId, target_date, request);
  const planId = unwrap(
    await supabaseAdmin.rpc('save_production_plan', {
      p_business_id: businessId,
      p_user_id: null,
      p_run_id: runId,
      p_target_date: plan.target_date,
      p_status: 'draft',
      p_note: null,
      p_context: {
        warnings: plan.warnings,
        orders: plan.orders,
        extra_orders: plan.extra_orders,
        request,
      },
      p_items: plan.items,
    }),
  ) as string;
  await auditAgent(businessId, runId, 'plan.draft_created', {
    plan_id: planId,
    date: plan.target_date,
    qty: plan.total,
  });
  res.status(201).json({ plan_id: planId, status: 'draft', ...planForAgent(plan) });
});

// KRITIS → hanya membuat permintaan persetujuan; rencana berlaku setelah pemilik menyetujui
productionInternal.post('/production-plans/submit', async (req, res) => {
  const { businessId, runId } = req.internal!;
  const body = parse(
    z
      .object({
        plan_id: uuid,
        reason: z.string().trim().min(10, 'alasan minimal 10 karakter, sertakan angka').max(1000),
      })
      .strict(),
    req.body,
  );
  const plan = unwrap(
    await supabaseAdmin
      .from('production_plans')
      .select(
        'id, target_date, context, items:production_plan_items(product_id, forecast_qty, order_qty, leftover_qty, suggested_qty, basis, product:products(name, category, unit, cost))',
      )
      .eq('id', body.plan_id)
      .eq('business_id', businessId)
      .maybeSingle(),
    'Draf rencana tidak ditemukan. Buat dulu dengan create_draft_plan.',
  );
  const context = plan.context as Pick<PlanResult, 'warnings' | 'orders' | 'extra_orders'>;
  const items = plan.items
    .map(({ product, ...i }) => {
      const p = product as unknown as {
        name: string;
        category: string;
        unit: string;
        cost: number;
      };
      return { ...i, name: p.name, category: p.category, unit: p.unit, unit_cost: Number(p.cost) };
    })
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const payload = {
    plan_id: plan.id,
    target_date: plan.target_date,
    items,
    total: items.reduce((s, i) => s + i.suggested_qty, 0),
    total_cost: items.reduce((s, i) => s + i.suggested_qty * i.unit_cost, 0),
    orders: context.orders,
    extra_orders: context.extra_orders,
    warnings: context.warnings,
  };
  const action = unwrap(
    await supabaseAdmin.rpc('submit_production_plan', {
      p_business_id: businessId,
      p_run_id: runId,
      p_plan_id: plan.id,
      p_payload: payload,
      p_reason: body.reason,
    }),
  ) as { id: string; status: string; expires_at: string };
  await auditAgent(businessId, runId, 'approval.requested', {
    pending_action_id: action.id,
    action_type: 'approve_production_plan',
    date: plan.target_date,
    qty: payload.total,
  });
  res.status(201).json({
    pending_action_id: action.id,
    status: action.status,
    action_type: 'approve_production_plan',
    expires_at: action.expires_at,
    payload,
  });
});
