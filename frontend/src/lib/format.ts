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
