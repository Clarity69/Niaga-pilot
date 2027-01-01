import { useApi } from '../../hooks/useApi';
import type { CategorySales, TrendPoint } from '../../lib/types';
import { CategoryBars } from './CategoryBars';
import { ChartCard } from './ChartCard';
import { TrendChart } from './TrendChart';
import { WeeklyBars } from './WeeklyBars';

/** Grafik lama (tren, mingguan, kategori). Hanya tampil bila VITE_LEGACY_FEATURES=true. */
export default function LegacyCharts() {
  const trend = useApi<{ data: TrendPoint[] }>('/api/analytics/trend?days=30');
  const week = useApi<{ data: TrendPoint[] }>('/api/analytics/trend?days=7');
  const categories = useApi<{ data: CategorySales[] }>('/api/analytics/by-category?days=30');
  return (
    <div className="mb-6 flex flex-col gap-6">
      <ChartCard
        title="Omzet per hari"
        subtitle="7 hari terakhir. Arahkan ke batang untuk melihat nilainya."
        height="h-64"
        loading={!week.data && !week.error}
        error={week.error}
        onRetry={week.reload}
      >
        {week.data && <WeeklyBars data={week.data.data} />}
      </ChartCard>
      <ChartCard
        title="Tren omzet harian"
        subtitle="30 hari terakhir"
        loading={!trend.data && !trend.error}
        error={trend.error}
        onRetry={trend.reload}
      >
        {trend.data && <TrendChart data={trend.data.data} />}
      </ChartCard>
      <ChartCard
        title="Penjualan per kategori"
        subtitle="30 hari terakhir"
        height="h-auto"
        loading={!categories.data && !categories.error}
        error={categories.error}
        onRetry={categories.reload}
      >
        {categories.data && <CategoryBars data={categories.data.data} />}
      </ChartCard>
    </div>
  );
}
