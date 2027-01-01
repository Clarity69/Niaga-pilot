import { useMemo } from 'react';
import { EvilAreaChart } from '@/components/evilcharts/charts/recharts-area-chart';
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart';
import {
  formatDay,
  formatDayLong,
  formatNumber,
  formatRupiah,
  formatRupiahShort,
} from '../../lib/format';
import type { TrendPoint } from '../../lib/types';

// Warna dibaca dari token CSS, jadi ikut berganti saat mode gelap.
const config = {
  revenue: {
    label: 'Omzet',
    colors: { light: ['var(--color-chart-1)'], dark: ['var(--color-chart-1)'] },
  },
} satisfies ChartConfig;

/** Tren omzet harian (area chart Evil Charts). Tooltip menampilkan omzet; sumbu memakai format Rupiah ringkas. */
export function TrendChart({ data }: { data: TrendPoint[] }) {
  const rows = useMemo(
    () =>
      data.map((d) => ({
        day: d.day,
        revenue: Number(d.revenue),
        transactions: Number(d.transactions),
      })),
    [data],
  );
  const transactionsByDay = useMemo(
    () => new Map(rows.map((r) => [formatDayLong(r.day), r.transactions])),
    [rows],
  );

  return (
    <EvilAreaChart
      className="h-full w-full"
      data={rows}
      config={config}
      xDataKey="day"
      curveType="monotone"
      animationType="left-to-right"
    >
      <EvilAreaChart.Grid />
      <EvilAreaChart.XAxis dataKey="day" tickFormatter={formatDay} minTickGap={24} />
      <EvilAreaChart.YAxis tickFormatter={(v: number) => formatRupiahShort(v)} />
      <EvilAreaChart.Tooltip
        labelFormatter={(label) => {
          const long = formatDayLong(String(label));
          const trx = transactionsByDay.get(long);
          return trx === undefined ? long : `${long}, ${formatNumber(trx)} transaksi`;
        }}
        valueFormatter={(value) => formatRupiah(Number(value))}
      />
      <EvilAreaChart.Area
        dataKey="revenue"
        variant="gradient"
        strokeVariant="solid"
        strokeWidth={2}
      >
        <EvilAreaChart.ActiveDot variant="colored-border" />
      </EvilAreaChart.Area>
    </EvilAreaChart>
  );
}
