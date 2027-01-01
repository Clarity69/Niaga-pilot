import { z } from 'zod';

/** Parameter `days` dengan batas yang sama untuk semua tool analisa. */
export const days = (def: number) => z.coerce.number().int().min(1).max(90).default(def);

/** Persentase perubahan, satu angka desimal. null bila pembandingnya nol. */
export const pct = (cur: number, prev: number) =>
  prev ? Math.round(((cur - prev) / prev) * 1000) / 10 : null;
