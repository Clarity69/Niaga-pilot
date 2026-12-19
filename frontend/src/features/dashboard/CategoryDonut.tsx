import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useChartColors } from '../../lib/chart';
import { formatRupiah } from '../../lib/format';
import type { CategorySales } from '../../lib/types';

/** Porsi omzet per kategori (donut) + legenda dengan persentase (tidak hanya warna). */
export function CategoryDonut({ data }: { data: CategorySales[] }) {
  const { series: CHART_COLORS, tooltipStyle, surface } = useChartColors();
  const total = data.reduce((s, c) => s + Number(c.revenue), 0);
  return (
    <div className="flex h-full flex-col gap-3 sm:flex-row sm:items-center">
      <div className="h-44 sm:h-full sm:w-1/2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="revenue"
              nameKey="category"
              innerRadius="58%"
              outerRadius="90%"
              paddingAngle={2}
              isAnimationActive={false}
            >
              {data.map((c, i) => (
                <Cell
                  key={c.category}
                  fill={CHART_COLORS[i % CHART_COLORS.length]}
                  stroke={surface}
                />
              ))}
            </Pie>
            <Tooltip
              {...tooltipStyle}
              formatter={(v, name) => [formatRupiah(Number(v)), String(name)]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-1 flex-col gap-2 text-sm">
        {data.map((c, i) => (
          <li key={c.category} className="flex items-center gap-2">
            <span
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
              aria-hidden
            />
            <span className="flex-1 text-ink-900">{c.category}</span>
            <span className="tabular-nums font-semibold text-ink-900">
              {total ? Math.round((Number(c.revenue) / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
