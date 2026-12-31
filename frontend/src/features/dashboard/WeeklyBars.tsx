import { useMemo } from 'react';
import { EvilBarChart } from '@/components/evilcharts/charts/recharts-bar-chart';
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart';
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

const config = {
  revenue: {
    label: 'Omzet',
    colors: { light: ['var(--color-chart-1)'], dark: ['var(--color-chart-1)'] },
  },
} satisfies ChartConfig;

/**
 * Omzet per hari dalam 7 hari terakhir (bar chart Evil Charts). Hari ini diberi label
 * "Hari ini" di sumbu; daftar teks tersembunyi menyediakan nilainya untuk pembaca layar.
 */
export function WeeklyBars({ data }: { data: TrendPoint[] }) {
  const today = isoToday();
  const rows = useMemo(
    () => data.map((d) => ({ day: d.day, revenue: Number(d.revenue) })),
    [data],
  );

  if (rows.every((r) => r.revenue === 0))
    return (
      <p className="flex h-full items-center justify-center text-sm text-ink-500">
        Belum ada penjualan minggu ini.
      </p>
    );

  return (
    <>
      <ul className="sr-only">
        {data.map((d) => (
          <li key={d.day}>
            {formatDayLong(d.day)}: {formatRupiah(Number(d.revenue))},{' '}
            {formatNumber(d.transactions)} transaksi
          </li>
        ))}
      </ul>
      <EvilBarChart className="h-full w-full" data={rows} config={config} barRadius={8}>
        <EvilBarChart.Grid />
        <EvilBarChart.XAxis
          dataKey="day"
          interval={0}
          tickFormatter={(day: string) =>
            day === today ? 'Hari ini' : weekday.format(new Date(`${day}T00:00:00Z`))
          }
        />
        <EvilBarChart.YAxis tickFormatter={(v: number) => formatRupiahShort(v)} />
        <EvilBarChart.Tooltip
          labelFormatter={(label) => formatDayLong(String(label))}
          valueFormatter={(value) => formatRupiah(Number(value))}
        />
        <EvilBarChart.Bar dataKey="revenue" variant="gradient" />
      </EvilBarChart>
    </>
  );
}
