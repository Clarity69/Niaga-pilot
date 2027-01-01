import { Router } from 'express';
import { z } from 'zod';
import { aiMode, callAi } from '../lib/aiService.js';
import { audit } from '../lib/audit.js';
import { expirePending } from '../lib/production.js';
import { unwrap } from '../lib/db.js';
import { HttpError } from '../lib/http.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse } from '../lib/validate.js';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const agentRouter = Router();
agentRouter.use(requireAuth);

/** Pemakaian kuota instruksi agent dalam 60 menit terakhir (dihitung dari database). */
async function agentQuota(businessId: string) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const rows = unwrap(
    await supabaseAdmin
      .from('agent_runs')
      .select('created_at')
      .eq('business_id', businessId)
      .gte('created_at', since)
      .order('created_at', { ascending: true }),
  );
  const limit = config.AGENT_RUNS_PER_HOUR;
  const used = rows.length;
  // Slot berikutnya terbuka saat run tertua di jendela berumur 60 menit
  const resetAt =
    used >= limit ? new Date(new Date(rows[used - limit].created_at).getTime() + 3600_000) : null;
  return {
    limit,
    used,
    remaining: Math.max(0, limit - used),
    reset_at: resetAt?.toISOString() ?? null,
  };
}

/**
 * Run yang berhenti tanpa kabar (layanan AI mati atau di-restart) tidak boleh mengunci agent selamanya.
 * Batas kerja agent 2 menit, jadi 5 menit tanpa perubahan berarti sudah berhenti. Dipanggil juga saat
 * riwayat dibaca, karena tombol "Jalankan agent" terkunci selama masih ada run aktif.
 */
async function failStaleRuns(businessId: string) {
  unwrap(
    await supabaseAdmin
      .from('agent_runs')
      .update({
        status: 'failed',
        error: 'Agent berhenti sebelum selesai. Jalankan ulang instruksi.',
      })
      .eq('business_id', businessId)
      .in('status', ['planning', 'running'])
      .lt('updated_at', new Date(Date.now() - 5 * 60_000).toISOString())
      .select('id'),
  );
}

// GET /api/agent/quota → sisa instruksi jam ini (ditampilkan di Agent Workspace)
agentRouter.get('/quota', async (req, res) => {
  const [quota, mode] = await Promise.all([agentQuota(req.auth!.businessId), aiMode()]);
  res.json({ data: { ...quota, mode } });
});

const RUN_FIELDS = 'id, instruction, status, plan, summary, error, user_id, created_at, updated_at';

// POST /api/agent/runs — owner memberi instruksi; agent berjalan di latar belakang (AI service).
agentRouter.post('/runs', requireRole('owner'), async (req, res) => {
  const auth = req.auth!;
  const body = parse(
    z
      .object({
        instruction: z
          .string()
          .trim()
          .min(5, 'minimal 5 karakter')
          .max(500, 'maksimal 500 karakter'),
      })
      .strict(),
    req.body,
  );

  await Promise.all([expirePending(auth.businessId), failStaleRuns(auth.businessId)]);

  // Satu run aktif per usaha: mencegah aksi ganda dan pemborosan kuota LLM.
  const { data: active } = await supabaseAdmin
    .from('agent_runs')
    .select('id')
    .eq('business_id', auth.businessId)
    .in('status', ['planning', 'running'])
    .limit(1);
  if (active?.length)
    throw new HttpError(
      409,
      'Agent masih mengerjakan instruksi sebelumnya. Tunggu sampai selesai.',
    );

  const quota = await agentQuota(auth.businessId);
  if (quota.remaining === 0) {
    const at = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Makassar',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(quota.reset_at!));
    throw new HttpError(
      429,
      `Batas ${quota.limit} instruksi per jam tercapai. Coba lagi sekitar pukul ${at} WITA.`,
    );
  }

  const business = unwrap(
    await supabaseAdmin.from('businesses').select('name, city').eq('id', auth.businessId).single(),
  );
  const out = await callAi<{ run_id: string }>('/agent/runs', {
    business_id: auth.businessId,
    user_id: auth.userId,
    user_name: auth.fullName,
    business_name: business.name,
    business_city: business.city,
    instruction: body.instruction,
  });
  await audit(auth, 'agent.run_started', { run_id: out.run_id, instruction: body.instruction });
  res.status(202).json({ run_id: out.run_id });
});

// GET /api/agent/runs — riwayat instruksi (owner & staff dapat melihat)
agentRouter.get('/runs', async (req, res) => {
  const q = parse(
    z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) }),
    req.query,
  );
  await failStaleRuns(req.auth!.businessId);
  const data = unwrap(
    await supabaseAdmin
      .from('agent_runs')
      .select('id, instruction, status, summary, error, created_at, updated_at')
      .eq('business_id', req.auth!.businessId)
      .order('created_at', { ascending: false })
      .limit(q.limit),
  );
  res.json({ data });
});

// GET /api/agent/runs/:id — detail run + langkah + permintaan persetujuan
agentRouter.get('/runs/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const businessId = req.auth!.businessId;
  await Promise.all([expirePending(businessId), failStaleRuns(businessId)]);
  const run = unwrap(
    await supabaseAdmin
      .from('agent_runs')
      .select(RUN_FIELDS)
      .eq('id', id)
      .eq('business_id', businessId)
      .maybeSingle(),
    'Agent run tidak ditemukan.',
  );
  const [steps, actions] = await Promise.all([
    supabaseAdmin
      .from('agent_steps')
      .select('id, idx, type, tool_name, input, output, status, duration_ms, created_at')
      .eq('run_id', id)
      .eq('business_id', businessId)
      .order('idx'),
    supabaseAdmin
      .from('pending_actions')
      .select(
        'id, action_type, payload, reason_from_agent, status, decision_note, decided_at, executed_at, result, created_at, expires_at',
      )
      .eq('run_id', id)
      .eq('business_id', businessId)
      .order('created_at'),
  ]);
  res.json({ data: { ...run, steps: unwrap(steps), pending_actions: unwrap(actions) } });
});
