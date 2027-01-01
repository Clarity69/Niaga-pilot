import { lazy, Suspense } from 'react';
import { Link, Navigate } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { Bot, Hand } from '../components/icons';
import { Card } from '../components/ui/Card';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { Term } from '../components/ui/Term';
import { usePending } from '../features/approvals/pending-context';
import { ChartCard } from '../features/dashboard/ChartCard';
import { CriticalStockList } from '../features/dashboard/CriticalStockList';
import { KpiCard } from '../features/dashboard/KpiCard';
import { TopProductsChart } from '../features/dashboard/TopProductsChart';
import { WeekRevenue } from '../features/dashboard/WeekRevenue';
import { useApi } from '../hooks/useApi';
import { useRefresh } from '../hooks/useRefresh';
import { ASK_PLAN } from '../lib/agentSuggestions';
import { formatDate, formatFullDay, formatNumber, formatRupiah } from '../lib/format';
import { env } from '../lib/env';
import type {
  AnalyticsSummary,
  ProductionDay,
  ProductionToday,
  StockoutRow,
  TopProduct,
  TrendPoint,
} from '../lib/types';

const LegacyCharts = lazy(() => import('../features/dashboard/LegacyCharts'));

const cta =
  'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 text-sm font-semibold text-on-primary hover:bg-primary-700';

/** Satu langkah berikutnya untuk pemilik, dipilih dari keadaan hari ini. */
function NextStep({ day, pending }: { day: ProductionToday; pending: number }) {
  const next = formatFullDay(day.next.date);
  const ask = `/agent?instruksi=${encodeURIComponent(ASK_PLAN)}`;
  const stale = day.unclosed_day !== null && day.unclosed_day < day.date;
  let title = `Rencana ${next} sudah siap`;
  let text = `${formatNumber(
    day.next.approved?.items.reduce((s, i) => s + i.final_qty, 0) ?? 0,
  )} buah, disetujui. Karyawan sudah bisa melihatnya.`;
  let action = (
    <Link to="/produksi" className={cta}>
      Lihat produksi
    </Link>
  );
  if (pending > 0) {
    title = 'Ada rencana yang menunggu keputusan Anda';
    text = 'Periksa jumlahnya, koreksi bila perlu, lalu setujui.';
    action = (
      <Link to="/persetujuan" className={cta}>
        <Hand size={16} aria-hidden /> Tinjau rencana
      </Link>
    );
  } else if (stale) {
    title = `${formatFullDay(day.unclosed_day!)} belum ditutup`;
    text = 'Sisa hari itu belum dihitung, jadi saran berikutnya bisa terlalu banyak.';
  } else if (day.next.approved && day.next.orders_changed) {
    title = `Pesanan berubah setelah rencana ${next} disetujui`;
    text = 'Susun ulang supaya pesanan itu ikut dihitung.';
    action = (
      <Link to={ask} className={cta}>
        <Bot size={16} aria-hidden /> Susun ulang
      </Link>
    );
  } else if (!day.next.approved) {
    title = `Tentukan produksi ${next}`;
    text = day.closed_today
      ? 'Sisa hari ini sudah dihitung. Rencana siap disusun.'
      : 'Lebih tepat disusun setelah karyawan menutup hari, tetapi bisa dimulai sekarang.';
    action = (
      <Link to={ask} className={cta}>
        <Bot size={16} aria-hidden />{' '}
        <span>
          Minta <Term>agent</Term> menyusun
        </span>
      </Link>
    );
  }
  return (
    <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="min-w-0">
        <h2 className="text-lg font-semibold text-ink-900">{title}</h2>
        <p className="mt-1 text-sm text-ink-500">{text}</p>
      </div>
      {action}
    </div>
  );
}

/** Ringkasan pemilik: langkah berikutnya, angka 7 hari, dan seberapa pas produksinya. */
export default function DashboardPage() {
  const { isOwner } = useAuth();
  return isOwner ? <OwnerDashboard /> : <Navigate to="/kasir" replace />;
}

function OwnerDashboard() {
  const { me } = useAuth();
  const { count } = usePending();
  const day = useApi<{ data: ProductionToday }>('/api/production/today');
  const summary = useApi<{ data: AnalyticsSummary }>('/api/analytics/summary?days=7');
  const week = useApi<{ data: TrendPoint[] }>('/api/analytics/trend?days=7');
  const history = useApi<{ data: ProductionDay[] }>('/api/production/history?days=7');
  const top = useApi<{ data: TopProduct[] }>('/api/analytics/top-products?days=7&limit=6');
  const stockout = useApi<{ data: StockoutRow[] }>('/api/analytics/stockout?days=14');
  useRefresh(day.reload);

  const s = summary.data?.data;
  const loading = summary.loading && !s;
  const rows = history.data?.data ?? [];
  const closed = rows.filter((r) => r.closed);
  const made = closed.reduce((a, r) => a + r.produced, 0);
  const wasted = closed.reduce((a, r) => a + (r.wasted ?? 0), 0);
  const products = [...new Set(rows.map((r) => r.product_id))].map((id) => {
    const mine = closed.filter((r) => r.product_id === id);
    return {
      id,
      name: rows.find((r) => r.product_id === id)!.name,
      wasted: mine.reduce((a, r) => a + (r.wasted ?? 0), 0),
      made: mine.reduce((a, r) => a + r.produced, 0),
      soldOut: mine.filter((r) => r.sold + r.sold_order > 0 && !r.kept && !r.wasted).length,
    };
  });
  const over = products
    .filter((p) => p.wasted > 0)
    .sort((a, b) => b.wasted - a.wasted)
    .slice(0, 4);
  const under = products
    .filter((p) => p.soldOut > 0)
    .sort((a, b) => b.soldOut - a.soldOut)
    .slice(0, 4);
  const error = day.error ?? summary.error ?? history.error;

  return (
    <>
      <PageHeader
        title={<>Halo, {me?.user.fullName.split(' ')[0]}</>}
        description={`${me?.business.name}, ${formatDate(new Date())}`}
      />
      {error && (
        <div className="mb-6">
          <ErrorBanner
            message={error}
            onRetry={() => {
              day.reload();
              summary.reload();
              history.reload();
            }}
          />
        </div>
      )}
      <section
        aria-label="Langkah berikutnya"
        className="mb-6 overflow-hidden rounded-2xl border border-border bg-surface"
      >
        {day.data ? (
          <NextStep day={day.data.data} pending={count} />
        ) : (
          !day.error && <Skeleton className="m-6 h-12" />
        )}
        <div className="grid border-t border-border lg:grid-cols-[3fr_2fr]">
          <div className="flex flex-col gap-5 p-5 sm:p-6">
            <KpiCard
              lead
              href="/penjualan"
              hrefLabel="Penjualan"
              label="Omzet 7 hari terakhir"
              loading={loading}
              value={s && formatRupiah(Number(s.revenue))}
              current={s && Number(s.revenue)}
              previous={s && Number(s.revenue_prev)}
            />
            {week.data ? (
              <WeekRevenue data={week.data.data} />
            ) : (
              !week.error && <Skeleton className="h-36 w-full" />
            )}
          </div>
          <div className="flex flex-col justify-between divide-y divide-border border-t border-border px-5 sm:px-6 lg:border-t-0 lg:border-l [&>*]:py-4">
            <KpiCard
              label="Order"
              loading={loading}
              value={s && formatNumber(s.transactions)}
              current={s?.transactions}
              previous={s?.transactions_prev}
            />
            <KpiCard
              label="Barang terjual"
              loading={loading}
              value={s && formatNumber(s.units)}
              current={s?.units}
              previous={s?.units_prev}
            />
            <KpiCard
              href="/produksi"
              hrefLabel="Produksi"
              label="Dibuang"
              loading={history.loading && !history.data}
              value={history.data && `${formatNumber(wasted)} buah`}
              footnote={
                made > 0
                  ? `${Math.round((wasted / made) * 100)}% dari ${formatNumber(made)} dibuat`
                  : 'Belum ada tutup hari'
              }
            />
          </div>
        </div>
      </section>

      <div className="mb-6 grid items-start gap-6 lg:grid-cols-2">
        {[
          {
            title: 'Paling banyak dibuang',
            hint: '7 hari terakhir. Kandidat untuk dikurangi.',
            rows: over.map((p) => ({
              ...p,
              text: `${formatNumber(p.wasted)} dari ${formatNumber(p.made)}`,
            })),
            empty: 'Tidak ada yang dibuang.',
          },
          {
            title: 'Paling sering habis',
            hint: 'Habis sebelum tutup, jadi permintaannya bisa lebih tinggi dari yang tercatat.',
            rows: under.map((p) => ({ ...p, text: `${formatNumber(p.soldOut)} hari` })),
            empty: 'Tidak ada yang habis.',
          },
        ].map((b) => (
          <Card key={b.title} className="p-5">
            <h2 className="text-lg font-semibold text-ink-900">{b.title}</h2>
            <p className="mb-2 text-xs text-ink-500">{b.hint}</p>
            {!history.data ? (
              <Skeleton className="h-32 w-full" />
            ) : b.rows.length === 0 ? (
              <p className="py-4 text-sm text-ink-500">{b.empty}</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {b.rows.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3 py-2.5">
                    <span className="text-ink-900">{p.name}</span>
                    <span className="font-semibold tabular-nums">{p.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>

      <div className="mb-6 grid items-start gap-6 lg:grid-cols-2">
        <ChartCard
          title="Produk terlaris"
          height="h-auto"
          subtitle="Berdasarkan omzet, 7 hari terakhir"
          loading={top.loading && !top.data}
          error={top.error}
          onRetry={top.reload}
        >
          {top.data && (
            <TopProductsChart data={top.data.data.filter((p) => Number(p.revenue) > 0)} />
          )}
        </ChartCard>
        <Card className="p-5">
          <h2 className="text-lg font-semibold text-ink-900">Stok minuman & barang lain</h2>
          <p className="mb-2 text-xs text-ink-500">
            Yang perlu dibeli lagi, dari rata-rata penjualan 14 hari.
          </p>
          {stockout.error ? (
            <ErrorBanner message={stockout.error} onRetry={stockout.reload} />
          ) : !stockout.data ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <CriticalStockList rows={stockout.data.data} />
          )}
        </Card>
      </div>
      {env.legacy && (
        <Suspense fallback={null}>
          <LegacyCharts />
        </Suspense>
      )}
    </>
  );
}
