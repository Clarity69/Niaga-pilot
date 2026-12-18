import { Router } from 'express';
import { z } from 'zod';
import { ActionError, executeAction, releaseTarget, type PendingAction } from '../lib/actions.js';
import { callAi } from '../lib/aiService.js';
import { audit } from '../lib/audit.js';
import { unwrap } from '../lib/db.js';
import { HttpError } from '../lib/http.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse } from '../lib/validate.js';
import { requireAuth, requireRole, type AuthContext } from '../middleware/auth.js';

/**
 * Pusat Persetujuan — APPROVAL GATE (AGENT.md §3): satu-satunya jalan mengeksekusi aksi kritis.
 * Hanya owner dari usaha yang sama yang dapat menyetujui/menolak; staff hanya dapat melihat.
 */
export const approvalsRouter = Router();
approvalsRouter.use(requireAuth);

const FIELDS =
  'id, run_id, action_type, payload, reason_from_agent, status, decision_note, decided_at, executed_at, result, created_at, decided_by, run:agent_runs(instruction)';

// GET /api/approvals?status=pending|history&limit=
approvalsRouter.get('/', async (req, res) => {
  const q = parse(
    z.object({
      status: z.enum(['pending', 'history']).default('pending'),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }),
    req.query,
  );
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
  res.json({
    data: rows.map(({ decided_by, run, ...r }) => ({
      ...r,
      instruction: (run as { instruction?: string } | null)?.instruction ?? null,
      decided_by_name: decided_by ? (names.get(decided_by) ?? null) : null,
    })),
  });
});

// GET /api/approvals/count → jumlah yang menunggu (badge navigasi)
approvalsRouter.get('/count', async (req, res) => {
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
      .select('id, run_id, business_id, action_type, payload, reason_from_agent'),
  );
  if (rows.length === 0) {
    const { data } = await supabaseAdmin
      .from('pending_actions')
      .select('status')
      .eq('id', id)
      .eq('business_id', auth.businessId)
      .maybeSingle();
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
    await callAi(
      '/agent/resume',
      { run_id: a.run_id, pending_action_id: a.id, decision, note, result },
      15_000,
    );
    return true;
  } catch (e) {
    console.error('Gagal melanjutkan agent run', a.run_id, e);
    return false;
  }
}

// POST /api/approvals/:id/approve (owner) → eksekusi → audit → lanjutkan agent
approvalsRouter.post('/:id/approve', requireRole('owner'), async (req, res) => {
  const auth = req.auth!;
  const { id } = parse(idParam, req.params);
  parse(z.object({}).strict(), req.body ?? {});
  const action = await claim(auth, id, 'approved', null);
  await audit(auth, 'approval.approved', {
    pending_action_id: id,
    action_type: action.action_type,
  });

  try {
    const result = await executeAction(action, auth);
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
