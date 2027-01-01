import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Skeleton } from '../../components/ui/Skeleton';
import { useApi } from '../../hooks/useApi';
import { formatNumber, formatRupiah } from '../../lib/format';
import { PAYMENT_LABEL } from '../../lib/labels';
import type { SalesToday } from '../../lib/types';

/** Rekap hari ini per metode pembayaran, untuk mencocokkan laci kas dan mutasi bank. */
export function TodayRecap() {
  const { data, error, reload } = useApi<{ data: SalesToday }>('/api/sales/today');
  if (error)
    return (
      <div className="mb-6">
        <ErrorBanner message={error} onRetry={reload} />
      </div>
    );
  const t = data?.data;
  if (!t) return <Skeleton className="mb-6 h-28 w-full" />;
  return (
    <section
      aria-label="Rekap hari ini"
      className="mb-6 rounded-2xl border border-border bg-surface p-5"
    >
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <dt className="text-sm text-ink-500">Penjualan hari ini</dt>
          <dd className="text-xl font-bold tabular-nums text-ink-900">{formatRupiah(t.total)}</dd>
          <dd className="text-xs text-ink-500">{formatNumber(t.transactions)} order</dd>
        </div>
        {(['cash', 'qris', 'transfer'] as const).map((m) => (
          <div key={m}>
            <dt className="text-sm text-ink-500">{PAYMENT_LABEL[m]}</dt>
            <dd className="text-xl font-bold tabular-nums text-ink-900">
              {formatRupiah(t.received[m])}
            </dd>
          </div>
        ))}
      </dl>
      {(t.deposits_used > 0 || t.deposits_new > 0 || t.voided > 0 || t.stock_warnings > 0) && (
        <p className="mt-3 text-sm text-ink-700">
          {[
            t.deposits_new > 0 &&
              `Di luar angka di atas: uang muka ${formatRupiah(t.deposits_new)} dari pesanan yang dicatat hari ini.`,
            t.deposits_used > 0 &&
              `Uang muka ${formatRupiah(t.deposits_used)} untuk pesanan yang diserahkan hari ini tidak dihitung lagi.`,
            t.voided > 0 && `${formatNumber(t.voided)} order dibatalkan.`,
            t.stock_warnings > 0 &&
              `${formatNumber(t.stock_warnings)} order disimpan saat stok tercatat kurang.`,
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      )}
    </section>
  );
}
