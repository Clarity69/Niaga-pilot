import { useEffect, useState } from 'react';
import {
  BUSINESS_TZ,
  formatDayLong,
  formatNumber,
  formatRupiah,
  formatRupiahShort,
} from '../../lib/format';
import type { TrendPoint } from '../../lib/types';

// Tanggal kalender "YYYY-MM-DD" dibaca sebagai UTC agar tidak bergeser hari (sama dengan formatDay).
const weekday = new Intl.DateTimeFormat('id-ID', { weekday: 'short', timeZone: 'UTC' });
const isoToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TZ }).format(new Date());

/**
 * Omzet per hari dalam 7 hari terakhir sebagai batang membulat. Batang yang disorot,
 * difokus atau diklik menampilkan nilainya; hari ini ditandai warna lebih tua.
 * Hanya transform/opacity yang bergerak, dan langsung diam bila pengguna mengurangi gerakan.
 */
export function WeeklyBars({ data }: { data: TrendPoint[] }) {
  const today = isoToday();
  const todayIndex = data.findIndex((d) => d.day === today);
  const [selected, setSelected] = useState(todayIndex >= 0 ? todayIndex : data.length - 1);
  const [grown, setGrown] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const max = Math.max(...data.map((d) => Number(d.revenue)), 0);
  if (data.length === 0 || max === 0)
    return (
      <p className="flex h-full items-center justify-center text-sm text-ink-500">
        Belum ada penjualan minggu ini.
      </p>
    );

  return (
    <div className="flex h-full flex-col">
      <p className="sr-only">
        Omzet tiap hari selama 7 hari terakhir. Pilih satu batang untuk melihat nilainya.
      </p>
      <ol className="grid min-h-0 flex-1 grid-cols-7 gap-2 sm:gap-3">
        {data.map((d, i) => {
          const revenue = Number(d.revenue);
          const pct = Math.max((revenue / max) * 100, 0);
          const isToday = d.day === today;
          const on = i === selected;
          return (
            <li key={d.day} className="grid min-w-0 grid-rows-[1fr_auto] gap-2">
              <div className="flex flex-col pt-8">
                <div className="relative flex flex-1 flex-col justify-end">
                  <span
                    aria-hidden
                    // Batang punya tinggi minimum 2,5rem (target sentuh), jadi label selalu di atasnya.
                    style={{ bottom: `calc(max(${pct}%, 2.5rem) + 6px)` }}
                    className={`pointer-events-none absolute left-1/2 z-[1] -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-surface px-1.5 py-0.5 text-xs font-semibold tabular-nums text-ink-900 shadow-sm transition-opacity duration-200 motion-reduce:transition-none ${
                      on ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    {formatRupiahShort(revenue)}
                  </span>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={`${formatDayLong(d.day)}${isToday ? ', hari ini' : ''}: ${formatRupiah(revenue)}, ${formatNumber(d.transactions)} transaksi`}
                    onPointerEnter={() => setSelected(i)}
                    onFocus={() => setSelected(i)}
                    onClick={() => setSelected(i)}
                    style={{ height: `${pct}%` }}
                    className="relative min-h-10 w-full overflow-hidden rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    <span
                      className={`absolute inset-0 origin-bottom rounded-[inherit] transition-transform duration-500 ease-out motion-reduce:transition-none ${
                        grown ? 'scale-y-100' : 'scale-y-0 motion-reduce:scale-y-100'
                      } ${
                        on
                          ? 'bg-primary-600'
                          : revenue === 0
                            ? 'bg-well'
                            : isToday
                              ? 'bg-primary-700'
                              : 'bg-primary-100 hover:bg-primary-600/40 active:bg-primary-600/60'
                      }`}
                      style={{ transitionDelay: `${i * 50}ms` }}
                    />
                  </button>
                </div>
              </div>
              <span
                aria-hidden
                className={`truncate text-center text-xs ${
                  isToday
                    ? 'font-semibold text-primary-700'
                    : on
                      ? 'font-semibold text-ink-900'
                      : 'text-ink-500'
                }`}
              >
                {weekday.format(new Date(`${d.day}T00:00:00Z`))}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
