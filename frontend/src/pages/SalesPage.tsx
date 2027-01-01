import { Receipt, ShoppingCart } from '../components/icons';
import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import { Field, Select } from '../components/ui/Field';
import { PageHeader } from '../components/ui/PageHeader';
import { Pagination } from '../components/ui/Pagination';
import { TableSkeleton } from '../components/ui/Skeleton';
import { TodayRecap } from '../features/sales/TodayRecap';
import { SaleDetailModal } from '../features/sales/SaleDetailModal';
import { useApi } from '../hooks/useApi';
import { formatDateTime, formatNumber, formatRupiah } from '../lib/format';
import { CHANNEL_LABEL, PAYMENT_LABEL } from '../lib/labels';
import type { Channel, Paged, SaleListItem } from '../lib/types';

const PAGE_SIZE = 20;
const CHANNEL_TONE: Record<Channel, 'neutral' | 'success' | 'info'> = {
  offline: 'neutral',
  whatsapp: 'success',
  online: 'info',
};

export default function SalesPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [channel, setChannel] = useState('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [detail, setDetail] = useState<string | null>(null);

  const closeDetail = useCallback(() => setDetail(null), []);

  const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (channel) params.set('channel', channel);
  const { data, error, loading, reload } = useApi<Paged<SaleListItem>>(`/api/sales?${params}`);

  // Setiap filter berubah, kembali ke halaman 1
  const onFilter = (fn: (v: string) => void) => (e: { target: { value: string } }) => {
    fn(e.target.value);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title="Penjualan"
        description="Rekap uang masuk hari ini dan riwayat order."
        actions={
          <Link
            to="/kasir"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary-600 px-4 text-sm font-semibold text-on-primary hover:bg-primary-700"
          >
            <ShoppingCart size={18} aria-hidden /> Buka kasir
          </Link>
        }
      />
      <TodayRecap key={version} />
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border p-4">
          <DateRangeFilter
            value={{ from, to }}
            onChange={(r) => {
              setFrom(r.from);
              setTo(r.to);
              setPage(1);
            }}
          />
          <Field label="Saluran" className="w-full sm:w-56">
            <Select value={channel} onChange={onFilter(setChannel)}>
              <option value="">Semua saluran</option>
              <option value="offline">Toko (langsung)</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="online">Online</option>
            </Select>
          </Field>
        </div>

        {error && (
          <div className="p-4">
            <ErrorBanner message={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <TableSkeleton />}
        {!error && data && data.data.length === 0 && (
          <div className="p-4">
            <EmptyState
              icon={Receipt}
              title="Belum ada transaksi"
              description="Tidak ada penjualan pada filter ini."
            />
          </div>
        )}
        {!error && data && data.data.length > 0 && (
          <>
            <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
              <table className="w-full text-sm">
                <thead className="bg-canvas text-left text-sm font-medium text-ink-500">
                  <tr>
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3">Pemesan</th>
                    <th className="px-4 py-3">Saluran</th>
                    <th className="px-4 py-3">Bayar</th>
                    <th className="px-4 py-3 text-right">Item</th>
                    <th className="px-4 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.data.map((s) => (
                    <tr
                      key={s.id}
                      className="cursor-pointer hover:bg-canvas"
                      onClick={() => setDetail(s.id)}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          className="text-left font-medium text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                          onClick={() => setDetail(s.id)}
                        >
                          {formatDateTime(s.created_at)}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        {s.customer_name ? (
                          <span className="text-ink-900">{s.customer_name}</span>
                        ) : (
                          <span className="text-ink-500">Pembeli umum</span>
                        )}
                        {s.special_order_id && (
                          <span className="block text-xs text-ink-500">Pesanan khusus</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={CHANNEL_TONE[s.channel]}>{CHANNEL_LABEL[s.channel]}</Badge>
                      </td>
                      <td className="px-4 py-3">{PAYMENT_LABEL[s.payment_method]}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatNumber(s.item_count)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        <span className={s.voided_at ? 'text-ink-500 line-through' : ''}>
                          {formatRupiah(Number(s.total))}
                        </span>
                        {s.voided_at && (
                          <span className="block text-xs font-normal text-danger-600">
                            dibatalkan
                          </span>
                        )}
                        {s.stock_warning && !s.voided_at && (
                          <span className="block text-xs font-normal text-accent-700">
                            stok tercatat kurang
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />
          </>
        )}
      </Card>
      <SaleDetailModal
        saleId={detail}
        onClose={closeDetail}
        onVoided={() => {
          reload();
          setVersion((v) => v + 1);
        }}
      />
    </>
  );
}
