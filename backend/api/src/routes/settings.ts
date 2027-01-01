import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { unwrap } from '../lib/db.js';
import { loadSettings } from '../lib/production.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse } from '../lib/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

/** Hari tutup mingguan dan batas jam persetujuan rencana produksi. Semua bisa membaca, pemilik mengubah. */
export const settingsRouter = Router();
settingsRouter.use(requireAuth);

settingsRouter.get('/', async (req, res) => {
  const s = await loadSettings(req.auth!.businessId);
  res.json({ data: { ...s, plan_deadline: s.plan_deadline.slice(0, 5) } });
});

settingsRouter.patch('/', requireRole('owner'), async (req, res) => {
  const body = parse(
    z
      .object({
        closed_weekdays: z.array(z.number().int().min(0).max(6)).max(6, 'minimal satu hari buka'),
        plan_deadline: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'format jam HH:MM'),
      })
      .strict(),
    req.body,
  );
  const closed_weekdays = [...new Set(body.closed_weekdays)].sort();
  unwrap(
    await supabaseAdmin
      .from('businesses')
      .update({ closed_weekdays, plan_deadline: body.plan_deadline })
      .eq('id', req.auth!.businessId)
      .select('id'),
  );
  await audit(req.auth!, 'settings.update', { closed_weekdays, plan_deadline: body.plan_deadline });
  res.json({ data: { closed_weekdays, plan_deadline: body.plan_deadline } });
});
