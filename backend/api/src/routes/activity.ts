import { Router } from 'express';
import { z } from 'zod';
import { unwrap } from '../lib/db.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';

/**
 * Log Aktivitas: jejak audit semua aksi agent dan pengguna (AGENT.md: semua aksi dicatat).
 * Pagination berbasis waktu (`before`) agar stabil saat ada entri baru.
 */
export const activityRouter = Router();
activityRouter.use(requireAuth);

activityRouter.get('/', async (req, res) => {
  const q = parse(
    z.object({
      actor: z.enum(['all', 'agent', 'user']).default('all'),
      before: z.iso.datetime({ offset: true }).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(40),
    }),
    req.query,
  );
  const businessId = req.auth!.businessId;
  let query = supabaseAdmin
    .from('audit_logs')
    .select('id, actor_type, actor_id, action, detail, created_at')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })
    .limit(q.limit + 1);
  if (q.actor !== 'all') query = query.eq('actor_type', q.actor);
  if (q.before) query = query.lt('created_at', q.before);
  const rows = unwrap(await query);
  const page = rows.slice(0, q.limit);

  // Nama pelaku: pengguna → profil; agent → instruksi run-nya
  const userIds = [
    ...new Set(page.filter((r) => r.actor_type === 'user' && r.actor_id).map((r) => r.actor_id!)),
  ];
  const runIds = [
    ...new Set(page.filter((r) => r.actor_type === 'agent' && r.actor_id).map((r) => r.actor_id!)),
  ];
  const [profiles, runs] = await Promise.all([
    userIds.length
      ? supabaseAdmin
          .from('profiles')
          .select('id, full_name, role')
          .in('id', userIds)
          .eq('business_id', businessId)
      : Promise.resolve({ data: [], error: null }),
    runIds.length
      ? supabaseAdmin
          .from('agent_runs')
          .select('id, instruction')
          .in('id', runIds)
          .eq('business_id', businessId)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const people = new Map(
    (unwrap(profiles) as { id: string; full_name: string; role: string }[]).map((p) => [p.id, p]),
  );
  const instr = new Map(
    (unwrap(runs) as { id: string; instruction: string }[]).map((r) => [r.id, r.instruction]),
  );

  res.json({
    data: page.map((r) => ({
      ...r,
      actor_name:
        r.actor_type === 'agent'
          ? 'Agent'
          : (people.get(r.actor_id ?? '')?.full_name ??
            (r.detail as { actor_name?: string } | null)?.actor_name ??
            'Pengguna'),
      actor_role: r.actor_type === 'user' ? (people.get(r.actor_id ?? '')?.role ?? null) : null,
      run_instruction: r.actor_type === 'agent' ? (instr.get(r.actor_id ?? '') ?? null) : null,
    })),
    next_before: rows.length > q.limit ? page[page.length - 1].created_at : null,
  });
});
