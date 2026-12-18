import { Plus, Receipt } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Field, Input, Select } from '../components/ui/Field';
import { PageHeader } from '../components/ui/PageHeader';
import { Pagination } from '../components/ui/Pagination';
import { TableSkeleton } from '../components/ui/Skeleton';
import { RecordSaleModal } from '../features/sales/RecordSaleModal';
import { SaleDetailModal } from '../features/sales/SaleDetailModal';
import { useApi } from '../hooks/useApi';
import { formatDateTime, formatNumber, formatRupiah } from '../lib/format';
import { CHANNEL_LABEL } from '../lib/labels';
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
  const [recording, setRecording] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);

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
        description="Telusuri transaksi dan catat penjualan baru. Stok berkurang otomatis."
        actions={
          <Button icon={<Plus size={18} aria-hidden />} onClick={() => setRecording(true)}>
            Catat penjualan
          </Button>
        }
      />
      <Card>
        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-3">
          <Field label="Dari tanggal">
            <Input type="date" value={from} max={to || undefined} onChange={onFilter(setFrom)} />
          </Field>
          <Field label="Sampai tanggal">
            <Input type="date" value={to} min={from || undefined} onChange={onFilter(setTo)} />
          </Field>
          <Field label="Saluran">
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
                <thead className="bg-canvas text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
                  <tr>
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3">Pelanggan</th>
                    <th className="px-4 py-3">Saluran</th>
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
                        {s.customer ? (
                          <>
                            <span className="text-ink-900">{s.customer.name}</span>
                            {s.customer.area && (
                              <span className="block text-xs text-ink-500">{s.customer.area}</span>
                            )}
                          </>
                        ) : (
                          <span className="text-ink-500">Pembeli umum</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={CHANNEL_TONE[s.channel]}>{CHANNEL_LABEL[s.channel]}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatNumber(s.item_count)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatRupiah(Number(s.total))}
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
      <RecordSaleModal
        open={recording}
        onClose={() => setRecording(false)}
        onSaved={() => (page === 1 ? reload() : setPage(1))}
      />
      <SaleDetailModal saleId={detail} onClose={() => setDetail(null)} />
    </>
  );
}
