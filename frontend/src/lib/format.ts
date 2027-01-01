// Format angka & tanggal gaya Indonesia (DESIGN.md §1): Rp1.250.000 dan 18 Des 2026.
// Tanggal ditampilkan dalam zona waktu usaha (Bontang = WITA) agar konsisten di semua perangkat.
export const BUSINESS_TZ = 'Asia/Makassar';

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const date = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: BUSINESS_TZ,
});
const dateTime = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: BUSINESS_TZ,
});

export const formatNumber = (n: number) => number.format(n);
export const formatRupiah = (n: number) => `${n < 0 ? '-' : ''}Rp${number.format(Math.abs(n))}`;
export const formatDate = (d: string | Date) => date.format(new Date(d));
export const formatDateTime = (d: string | Date) => dateTime.format(new Date(d));

const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
/** Rupiah ringkas untuk sumbu grafik: Rp1,2 jt, Rp12,5 rb */
export const formatRupiahShort = (n: number) => `Rp${compact.format(n)}`;

const dayMonth = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const weekdayDayMonth = new Intl.DateTimeFormat('id-ID', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
/** Tanggal kalender "YYYY-MM-DD" (tanpa jam) → "18 Des". Dibaca sebagai UTC agar tidak bergeser hari. */
export const formatDay = (isoDate: string) => dayMonth.format(new Date(`${isoDate}T00:00:00Z`));
export const formatDayLong = (isoDate: string) =>
  weekdayDayMonth.format(new Date(`${isoDate}T00:00:00Z`));

/** Persentase perubahan (null jika pembanding 0). */
export function percentChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}

const hour = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: BUSINESS_TZ,
});
export const formatTime = (d: string | Date) => hour.format(new Date(d));
const fullDay = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
/** "2027-01-04" → "Senin, 4 Januari" */
export const formatFullDay = (isoDate: string) => fullDay.format(new Date(`${isoDate}T00:00:00Z`));
