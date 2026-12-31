import { AlertTriangle, Package, Receipt, Wallet } from '../components/icons';
import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { Card } from '../components/ui/Card';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Select } from '../components/ui/Field';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { AttentionCard } from '../features/dashboard/AttentionCard';
import { CategoryBars } from '../features/dashboard/CategoryBars';
import { ChartCard } from '../features/dashboard/ChartCard';
import { CriticalStockList } from '../features/dashboard/CriticalStockList';
import { KpiCard } from '../features/dashboard/KpiCard';
import { TopProductsChart } from '../features/dashboard/TopProductsChart';
import { TrendChart } from '../features/dashboard/TrendChart';
import { WeeklyBars } from '../features/dashboard/WeeklyBars';
import { useApi } from '../hooks/useApi';
import { formatDate, formatNumber, formatRupiah } from '../lib/format';
import type {
  AnalyticsSummary,
  CategorySales,
  StockoutRow,
  TopProduct,
  TrendPoint,
} from '../lib/types';

const PERIODS = [7, 30, 90];

/**
 * Dashboard (DESIGN.md §4): kartu "minggu ini" (status, aksi, 4 KPI vs 7 hari sebelumnya), tren omzet,
 * produk terlaris, porsi kategori, stok kritis, dan kartu "Tanya Agent".
 * Semua angka dihitung fungsi SQL yang sama dengan yang dipakai agent.
 */
export default function DashboardPage() {
  const { me } = useAuth();
  const [period, setPeriod] = useState(30);

  const summary = useApi<{ data: AnalyticsSummary }>('/api/analytics/summary?days=7');
  const trend = useApi<{ data: TrendPoint[] }>(`/api/analytics/trend?days=${period}`);
  const week = useApi<{ data: TrendPoint[] }>('/api/analytics/trend?days=7');
  const top = useApi<{ data: TopProduct[] }>(`/api/analytics/top-products?days=${period}&limit=6`);
  const categories = useApi<{ data: CategorySales[] }>(`/api/analytics/by-category?days=${period}`);
  const stockout = useApi<{ data: StockoutRow[] }>('/api/analytics/stockout?days=14');

  const s = summary.data?.data;
  const firstName = me?.user.fullName.split(' ')[0] ?? '';
  const loadingKpi = summary.loading && !s;

  return (
    <>
      <PageHeader
        title={<>Halo, {firstName}</>}
        description={
          <>
            Ringkasan {me?.business.name}, {formatDate(new Date())}
          </>
        }
        actions={
          <label className="flex items-center gap-2 whitespace-nowrap text-sm text-ink-500">
            Periode grafik
            <Select
              value={period}
              onChange={(e) => setPeriod(Number(e.target.value))}
              className="w-36"
            >
              {PERIODS.map((p) => (
                <option key={p} value={p}>
                  {p} hari terakhir
                </option>
              ))}
            </Select>
          </label>
        }
      />

      {summary.error && (
        <div className="mb-6">
          <ErrorBanner message={summary.error} onRetry={summary.reload} />
        </div>
      )}
      <AttentionCard
        summary={s}
        stock={stockout.data?.data}
        failed={!!summary.error || !!stockout.error}
      >
        <section
          aria-label="Angka 7 hari terakhir"
          className="grid gap-px border-t border-border bg-border sm:grid-cols-2 xl:grid-cols-4"
        >
          <KpiCard
            icon={Wallet}
            emphasis
            href="/penjualan"
            hrefLabel="Penjualan"
            label="Omzet 7 hari terakhir"
            loading={loadingKpi}
            value={s && formatRupiah(Number(s.revenue))}
            current={s && Number(s.revenue)}
            previous={s && Number(s.revenue_prev)}
            series={week.data?.data.map((d) => Number(d.revenue))}
          />
          <KpiCard
            icon={Receipt}
            label="Transaksi"
            loading={loadingKpi}
            value={s && formatNumber(s.transactions)}
            current={s?.transactions}
            previous={s?.transactions_prev}
            series={week.data?.data.map((d) => Number(d.transactions))}
          />
          <KpiCard
            icon={Package}
            label="Produk terjual"
            loading={loadingKpi}
            value={s && formatNumber(s.units)}
            current={s?.units}
            previous={s?.units_prev}
          />
          <KpiCard
            icon={AlertTriangle}
            label="Produk stok kritis"
            loading={loadingKpi}
            tone={s && s.critical_stock > 0 ? 'danger' : 'default'}
            value={s && formatNumber(s.critical_stock)}
            footnote={
              s &&
              (s.out_of_stock > 0
                ? `${formatNumber(s.out_of_stock)} di antaranya sudah habis`
                : s.critical_stock > 0
                  ? 'Perlu segera direstok'
                  : 'Semua stok aman')
            }
          />
        </section>
      </AttentionCard>

      <div className="mb-6 grid gap-6 xl:grid-cols-12">
        <ChartCard
          className="xl:col-span-5"
          title="Omzet per hari"
          subtitle="7 hari terakhir. Arahkan ke batang untuk melihat nilainya."
          height="h-64"
          loading={week.loading && !week.data}
          error={week.error}
          onRetry={week.reload}
        >
          {week.data && <WeeklyBars data={week.data.data} />}
        </ChartCard>
        <Card className="p-5 xl:col-span-7">
          <h2 className="text-lg font-semibold text-ink-900">Stok kritis & perkiraan habis</h2>
          <p className="mb-2 text-xs text-ink-500">
            Perkiraan dari rata-rata penjualan 14 hari terakhir.
          </p>
          {stockout.error ? (
            <ErrorBanner message={stockout.error} onRetry={stockout.reload} />
          ) : stockout.loading && !stockout.data ? (
            <div className="flex flex-col gap-3 py-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : (
            stockout.data && <CriticalStockList rows={stockout.data.data} />
          )}
        </Card>
      </div>

      <div className="mb-6">
        <ChartCard
          title="Tren omzet harian"
          subtitle={`${period} hari terakhir`}
          loading={trend.loading && !trend.data}
          error={trend.error}
          onRetry={trend.reload}
        >
          {trend.data && <TrendChart data={trend.data.data} />}
        </ChartCard>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Produk terlaris"
          height="h-auto"
          subtitle={`Berdasarkan omzet, ${period} hari terakhir`}
          loading={top.loading && !top.data}
          error={top.error}
          onRetry={top.reload}
        >
          {top.data && (
            <TopProductsChart data={top.data.data.filter((p) => Number(p.revenue) > 0)} />
          )}
        </ChartCard>
        <ChartCard
          title="Penjualan per kategori"
          height="h-auto"
          subtitle={`Porsi omzet, ${period} hari terakhir`}
          loading={categories.loading && !categories.data}
          error={categories.error}
          onRetry={categories.reload}
        >
          {categories.data && <CategoryBars data={categories.data.data} />}
        </ChartCard>
      </div>
    </>
  );
}
