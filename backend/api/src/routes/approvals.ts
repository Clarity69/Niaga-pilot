import { Router } from 'express';
import { z } from 'zod';
import {
  ActionError,
  executeAction,
  releaseTarget,
  type FinalQuantities,
  type PendingAction,
} from '../lib/actions.js';
import { callAi } from '../lib/aiService.js';
import { audit } from '../lib/audit.js';
import { unwrap } from '../lib/db.js';
import { expirePending, ordersChangedSince } from '../lib/production.js';
import { HttpError } from '../lib/http.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse, uuid } from '../lib/validate.js';
import { requireAuth, requireRole, type AuthContext } from '../middleware/auth.js';

/**
 * Pusat Persetujuan — APPROVAL GATE (AGENT.md §3): satu-satunya jalan mengeksekusi aksi kritis.
 * Hanya owner dari usaha yang sama yang dapat menyetujui/menolak; staff hanya dapat melihat.
 */
export const approvalsRouter = Router();
approvalsRouter.use(requireAuth);

const FIELDS =
  'id, run_id, action_type, payload, reason_from_agent, status, decision_note, decided_at, executed_at, result, created_at, expires_at, decided_by, run:agent_runs(instruction)';

// GET /api/approvals?status=pending|history&limit=
approvalsRouter.get('/', async (req, res) => {
  const q = parse(
    z.object({
      status: z.enum(['pending', 'history']).default('pending'),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }),
    req.query,
  );
  await expirePending(req.auth!.businessId);
  let query = supabaseAdmin
    .from('pending_actions')
    .select(FIELDS)
    .eq('business_id', req.auth!.businessId);
  query = q.status === 'pending' ? query.eq('status', 'pending') : query.neq('status', 'pending');
  const rows = unwrap(
    await query
      .order(q.status === 'pending' ? 'created_at' : 'decided_at', {
        ascending: q.status === 'pending',
      })
      .limit(q.limit),
  );
  // Nama pemutus untuk riwayat
  const ids = [...new Set(rows.map((r) => r.decided_by).filter(Boolean))] as string[];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data } = await supabaseAdmin.from('profiles').select('id, full_name').in('id', ids);
    data?.forEach((p) => names.set(p.id, p.full_name));
  }
  // Pesanan bertambah/berubah setelah rencana disusun → pemilik perlu tahu sebelum menyetujui
  const stale = new Set<string>();
  if (q.status === 'pending')
    await Promise.all(
      rows
        .filter((r) => r.action_type === 'approve_production_plan')
        .map(async (r) => {
          const date = String((r.payload as { target_date?: string }).target_date);
          if (await ordersChangedSince(req.auth!.businessId, date, r.created_at)) stale.add(r.id);
        }),
    );
  res.json({
    data: rows.map(({ decided_by, run, ...r }) => ({
      ...r,
      orders_changed: stale.has(r.id),
      instruction: (run as { instruction?: string } | null)?.instruction ?? null,
      decided_by_name: decided_by ? (names.get(decided_by) ?? null) : null,
    })),
  });
});

// GET /api/approvals/count → jumlah yang menunggu (badge navigasi)
approvalsRouter.get('/count', async (req, res) => {
  await expirePending(req.auth!.businessId);
  const { count, error } = await supabaseAdmin
    .from('pending_actions')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', req.auth!.businessId)
    .eq('status', 'pending');
  if (error) throw error;
  res.json({ pending: count ?? 0 });
});

/**
 * Klaim aksi secara atomik: hanya baris berstatus 'pending' yang berubah.
 * Mencegah eksekusi ganda (klik dua kali, dua tab, dua owner bersamaan).
 */
async function claim(
  auth: AuthContext,
  id: string,
  status: 'approved' | 'rejected',
  note: string | null,
) {
  await expirePending(auth.businessId);
  const rows = unwrap(
    await supabaseAdmin
      .from('pending_actions')
      .update({
        status,
        decided_by: auth.userId,
        decided_at: new Date().toISOString(),
        decision_note: note,
      })
      .eq('id', id)
      .eq('business_id', auth.businessId)
      .eq('status', 'pending')
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .select('id, run_id, business_id, action_type, payload, reason_from_agent'),
  );
  if (rows.length === 0) {
    const { data } = await supabaseAdmin
      .from('pending_actions')
      .select('status')
      .eq('id', id)
      .eq('business_id', auth.businessId)
      .maybeSingle();
    if (data?.status === 'expired')
      throw new HttpError(
        409,
        'Permintaan ini sudah kedaluwarsa atau diganti rencana yang lebih baru.',
      );
    throw data
      ? new HttpError(409, 'Permintaan ini sudah diputuskan sebelumnya.')
      : new HttpError(404, 'Permintaan persetujuan tidak ditemukan.');
  }
  return rows[0] as PendingAction;
}

/** Lanjutkan agent dengan keputusan owner. Kegagalan tidak membatalkan keputusan yang sudah tercatat. */
async function resumeAgent(
  a: PendingAction,
  decision: 'approved' | 'rejected' | 'failed',
  note: string | null,
  result: Record<string, unknown> | null,
) {
  if (!a.run_id) return false;
  try {
    await callAi('/agent/resume', {
      run_id: a.run_id,
      pending_action_id: a.id,
      decision,
      note,
      result,
    });
    return true;
  } catch (e) {
    console.error('Gagal melanjutkan agent run', a.run_id, e);
    // Jangan biarkan run menggantung selamanya di "menunggu persetujuan"
    const { count } = await supabaseAdmin
      .from('pending_actions')
      .select('id', { count: 'exact', head: true })
      .eq('run_id', a.run_id)
      .eq('status', 'pending');
    if (!count)
      await supabaseAdmin
        .from('agent_runs')
        .update(
          decision === 'approved'
            ? {
                status: 'completed',
                summary: 'Disetujui dan sudah dijalankan. Ringkasan akhir agent tidak tersedia.',
              }
            : {
                status: 'failed',
                error:
                  'Keputusan tersimpan, tetapi agent tidak bisa melanjutkan. Beri instruksi baru.',
              },
        )
        .eq('id', a.run_id)
        .eq('status', 'awaiting_approval');
    return false;
  }
}

/** Koreksi jumlah hanya untuk produk yang memang ada di rencana itu. Diperiksa sebelum aksi diklaim. */
async function checkFinal(
  auth: AuthContext,
  id: string,
  items: { product_id: string; qty: number }[],
): Promise<FinalQuantities> {
  const action = unwrap(
    await supabaseAdmin
      .from('pending_actions')
      .select('action_type, payload')
      .eq('id', id)
      .eq('business_id', auth.businessId)
      .maybeSingle(),
    'Permintaan persetujuan tidak ditemukan.',
  );
  if (action.action_type !== 'approve_production_plan')
    throw new HttpError(400, 'Jumlah hanya bisa dikoreksi pada rencana produksi.');
  const allowed = new Set(
    (action.payload as { items: { product_id: string }[] }).items.map((i) => i.product_id),
  );
  if (items.some((i) => !allowed.has(i.product_id)))
    throw new HttpError(400, 'Ada produk yang tidak termasuk dalam rencana ini.');
  return Object.fromEntries(items.map((i) => [i.product_id, i.qty]));
}

// POST /api/approvals/:id/approve (owner) → eksekusi → audit → lanjutkan agent
approvalsRouter.post('/:id/approve', requireRole('owner'), async (req, res) => {
  const auth = req.auth!;
  const { id } = parse(idParam, req.params);
  const body = parse(
    z
      .object({
        // Hanya untuk rencana produksi: jumlah yang dikoreksi pemilik
        items: z
          .array(z.object({ product_id: uuid, qty: z.number().int().min(0).max(5000) }).strict())
          .max(200)
          .optional(),
      })
      .strict(),
    req.body ?? {},
  );
  const final = body.items ? await checkFinal(auth, id, body.items) : {};
  const action = await claim(auth, id, 'approved', null);
  await audit(auth, 'approval.approved', {
    pending_action_id: id,
    action_type: action.action_type,
  });

  try {
    const result = await executeAction(action, auth, final);
    unwrap(
      await supabaseAdmin
        .from('pending_actions')
        .update({ status: 'executed', result, executed_at: new Date().toISOString() })
        .eq('id', id)
        .select('id'),
    );
    await audit(auth, 'action.executed', {
      pending_action_id: id,
      action_type: action.action_type,
      result,
    });
    const agentResumed = await resumeAgent(action, 'approved', null, result);
    res.json({ status: 'executed', result, agent_resumed: agentResumed });
  } catch (e) {
    const message =
      e instanceof ActionError || e instanceof HttpError
        ? e.message
        : 'Eksekusi gagal karena kesalahan server.';
    if (!(e instanceof ActionError)) console.error('Eksekusi aksi gagal', id, e);
    await supabaseAdmin
      .from('pending_actions')
      .update({ status: 'failed', result: { error: message } })
      .eq('id', id);
    await releaseTarget(action, 'draft'); // draf bisa diajukan ulang setelah masalah diperbaiki
    await audit(auth, 'action.failed', {
      pending_action_id: id,
      action_type: action.action_type,
      error: message,
    });
    const agentResumed = await resumeAgent(action, 'failed', message, null);
    res.status(422).json({
      error: `Disetujui, tetapi gagal dieksekusi: ${message}`,
      status: 'failed',
      agent_resumed: agentResumed,
    });
  }
});

// POST /api/approvals/:id/reject (owner, alasan wajib) → agent menyusun ulang rencana
approvalsRouter.post('/:id/reject', requireRole('owner'), async (req, res) => {
  const auth = req.auth!;
  const { id } = parse(idParam, req.params);
  const { note } = parse(
    z
      .object({ note: z.string().trim().min(5, 'alasan penolakan minimal 5 karakter').max(500) })
      .strict(),
    req.body,
  );
  const action = await claim(auth, id, 'rejected', note);
  await releaseTarget(action, 'rejected');
  await audit(auth, 'approval.rejected', {
    pending_action_id: id,
    action_type: action.action_type,
    note,
  });
  const agentResumed = await resumeAgent(action, 'rejected', note, null);
  res.json({ status: 'rejected', agent_resumed: agentResumed });
});
