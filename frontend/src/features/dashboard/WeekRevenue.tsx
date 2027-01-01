import { formatDayLong, formatRupiah, formatRupiahShort } from '../../lib/format';
import type { TrendPoint } from '../../lib/types';

// Tanggal "YYYY-MM-DD" dibaca sebagai UTC agar tidak bergeser hari
const weekday = new Intl.DateTimeFormat('id-ID', { weekday: 'short', timeZone: 'UTC' });

/** Omzet per hari, 7 hari terakhir. Hari terakhir (hari ini) ditegaskan; hari tanpa penjualan tetap terlihat. */
export function WeekRevenue({ data }: { data: TrendPoint[] }) {
  const max = Math.max(1, ...data.map((d) => Number(d.revenue)));
  return (
    <ol className="grid h-36 grid-cols-7 gap-1.5 sm:gap-3">
      {data.map((d, i) => {
        const value = Number(d.revenue);
        const today = i === data.length - 1;
        return (
          <li key={d.day} className="flex min-w-0 flex-col justify-end text-center text-xs">
            <span className="sr-only">
              {formatDayLong(d.day)}: {formatRupiah(value)}
            </span>
            <span aria-hidden className="mb-1 truncate tabular-nums text-ink-500">
              {value ? formatRupiahShort(value).replace('Rp', '') : ''}
            </span>
            <span
              aria-hidden
              title={`${formatDayLong(d.day)}: ${formatRupiah(value)}`}
              style={{ height: value ? `${Math.max(4, (value / max) * 88)}px` : 2 }}
              className={`w-full rounded-t-sm ${value === 0 ? 'bg-border' : today ? 'bg-primary-600' : 'bg-primary-600/35'}`}
            />
            <span
              aria-hidden
              className={`mt-1.5 truncate ${today ? 'font-semibold text-ink-900' : 'text-ink-500'}`}
            >
              {today ? 'Hari ini' : weekday.format(new Date(`${d.day}T00:00:00Z`))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
