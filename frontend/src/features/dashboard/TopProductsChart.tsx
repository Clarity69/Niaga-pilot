import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { axisProps, COLORS, tooltipStyle } from '../../lib/chart';
import { formatNumber, formatRupiah, formatRupiahShort } from '../../lib/format';
import type { TopProduct } from '../../lib/types';

/** Produk terlaris berdasarkan omzet (bar horizontal agar nama produk terbaca). */
export function TopProductsChart({ data }: { data: TopProduct[] }) {
  const rows = data.map((p) => ({
    ...p,
    label: p.name.length > 22 ? `${p.name.slice(0, 21)}…` : p.name,
  }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke={COLORS.border} />
        <XAxis type="number" tickFormatter={(v: number) => formatRupiahShort(v)} {...axisProps} />
        <YAxis type="category" dataKey="label" width={150} {...axisProps} />
        <Tooltip
          {...tooltipStyle}
          cursor={{ fill: '#F8FAFC' }}
          labelFormatter={(_l, payload) =>
            (payload?.[0]?.payload as TopProduct | undefined)?.name ?? ''
          }
          formatter={(value, _n, item) => [
            `${formatRupiah(Number(value))} · ${formatNumber((item.payload as TopProduct).units)} terjual`,
            'Omzet',
          ]}
        />
        <Bar
          dataKey="revenue"
          fill={COLORS.primary}
          radius={[0, 6, 6, 0]}
          barSize={18}
          isAnimationActive={false}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
