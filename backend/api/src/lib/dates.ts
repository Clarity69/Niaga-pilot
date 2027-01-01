/** Tanggal kalender "YYYY-MM-DD" dalam zona waktu usaha (WITA). Tidak memakai jam perangkat/server. */
import { z } from 'zod';

export const BUSINESS_TZ = 'Asia/Makassar';
export const BUSINESS_UTC_OFFSET = '+08:00';

const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TZ });

export const businessToday = (now = new Date()) => isoDay.format(now);

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** 0 = Minggu … 6 = Sabtu */
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

const longDay = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
/** "Sabtu, 2 Januari 2027" */
export const dayText = (day: string) => longDay.format(new Date(`${day}T00:00:00Z`));

export const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'format tanggal YYYY-MM-DD')
  // Tolak tanggal mustahil seperti 2026-13-01 atau 2026-02-30
  .refine((d) => {
    const t = new Date(`${d}T00:00:00Z`);
    return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d);
  }, 'tanggal tidak valid');
