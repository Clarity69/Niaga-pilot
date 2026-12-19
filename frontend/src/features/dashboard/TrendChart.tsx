import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useChartColors } from '../../lib/chart';
import {
  formatDay,
  formatDayLong,
  formatNumber,
  formatRupiah,
  formatRupiahShort,
} from '../../lib/format';
import type { TrendPoint } from '../../lib/types';

/** Tren omzet harian (area chart). Tooltip menampilkan omzet + jumlah transaksi. */
export function TrendChart({ data }: { data: TrendPoint[] }) {
  const { primary, border, axisProps, tooltipStyle } = useChartColors();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primary} stopOpacity={0.25} />
            <stop offset="100%" stopColor={primary} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={border} />
        <XAxis dataKey="day" tickFormatter={formatDay} minTickGap={24} {...axisProps} />
        <YAxis tickFormatter={(v: number) => formatRupiahShort(v)} width={64} {...axisProps} />
        <Tooltip
          {...tooltipStyle}
          labelFormatter={(d) => formatDayLong(String(d))}
          formatter={(value, _name, item) => [
            `${formatRupiah(Number(value))}, ${formatNumber((item.payload as TrendPoint).transactions)} transaksi`,
            'Omzet',
          ]}
        />
        <Area
          type="monotone"
          dataKey="revenue"
          stroke={primary}
          strokeWidth={2}
          fill="url(#trendFill)"
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
