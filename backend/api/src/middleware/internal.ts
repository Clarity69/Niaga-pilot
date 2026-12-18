import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { HttpError } from '../lib/http.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { uuid } from '../lib/validate.js';

/**
 * Autentikasi endpoint /internal (hanya untuk AI service):
 * - header X-Internal-Token harus sama dengan INTERNAL_TOKEN (dibandingkan constant-time);
 * - X-Business-Id menentukan usaha; semua query dibatasi ke usaha ini;
 * - X-Agent-Run-Id (opsional) harus milik usaha yang sama — dipakai untuk audit & tautan draf.
 */
export interface InternalContext {
  businessId: string;
  runId: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      internal?: InternalContext;
    }
  }
}

function tokenOk(given: string | undefined): boolean {
  if (!config.INTERNAL_TOKEN || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(config.INTERNAL_TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function requireInternal(req: Request, _res: Response, next: NextFunction) {
  if (!tokenOk(req.header('x-internal-token')))
    throw new HttpError(401, 'Token internal tidak valid.');

  const businessId = uuid.safeParse(req.header('x-business-id'));
  if (!businessId.success) throw new HttpError(400, 'Header X-Business-Id tidak valid.');
  const runHeader = req.header('x-agent-run-id');
  const runId = runHeader ? uuid.safeParse(runHeader) : null;
  if (runId && !runId.success) throw new HttpError(400, 'Header X-Agent-Run-Id tidak valid.');

  if (runId) {
    const { data } = await supabaseAdmin
      .from('agent_runs')
      .select('id')
      .eq('id', runId.data)
      .eq('business_id', businessId.data)
      .maybeSingle();
    if (!data) throw new HttpError(403, 'Agent run tidak ditemukan untuk usaha ini.');
  } else {
    const { data } = await supabaseAdmin
      .from('businesses')
      .select('id')
      .eq('id', businessId.data)
      .maybeSingle();
    if (!data) throw new HttpError(403, 'Usaha tidak ditemukan.');
  }
  req.internal = { businessId: businessId.data, runId: runId?.data ?? null };
  next();
}
