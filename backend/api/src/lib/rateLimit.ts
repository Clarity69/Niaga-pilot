import type { NextFunction, Request, Response } from 'express';
import { HttpError } from './http.js';

/**
 * Pembatas laju sederhana (jendela tetap, di memori) untuk melindungi API dari banjir permintaan.
 * Cukup untuk satu instance demo; batas yang menyangkut kuota LLM dihitung dari database
 * (lihat agentQuota) agar tetap benar walau server di-restart.
 */
export function rateLimit(opts: {
  windowMs: number;
  max: number;
  key: (req: Request) => string;
  message: string;
}) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    const key = opts.key(req);
    const cur = hits.get(key);
    const entry = !cur || cur.reset <= now ? { count: 0, reset: now + opts.windowMs } : cur;
    entry.count += 1;
    hits.set(key, entry);
    res.setHeader('RateLimit-Limit', String(opts.max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, opts.max - entry.count)));
    if (entry.count > opts.max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      return next(new HttpError(429, opts.message));
    }
    next();
  };
}
