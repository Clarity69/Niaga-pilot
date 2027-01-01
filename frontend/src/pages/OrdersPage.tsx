import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CalendarRange, Pencil, Plus } from '../components/icons';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { TabBar } from '../components/ui/TabBar';
import { OrderActionModal } from '../features/orders/OrderActionModal';
import { OrderFormModal } from '../features/orders/OrderFormModal';
import { useApi } from '../hooks/useApi';
import { useRefresh } from '../hooks/useRefresh';
import { formatFullDay, formatNumber, formatRupiah } from '../lib/format';
import type { SpecialOrder } from '../lib/types';

/** Pesanan khusus (Snack Box dll.). Yang aktif otomatis ikut dihitung di rencana produksi. */
export default function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<'active' | 'history'>('active');
  const { data, error, loading, reload } = useApi<{ data: SpecialOrder[]; today: string }>(
    `/api/orders?status=${tab}`,
  );
  useRefresh(reload);
  const [editing, setEditing] = useState<SpecialOrder | 'new' | null>(
    params.has('baru') ? 'new' : null,
  );
  const [acting, setActing] = useState<{
    order: SpecialOrder;
    kind: 'complete' | 'cancel';
  } | null>(null);
  const closeForm = useCallback(() => {
    setEditing(null);
    setParams({}, { replace: true });
  }, [setParams]);
  const closeAction = useCallback(() => setActing(null), []);

  const today = data?.today ?? '';
  const orders = data?.data ?? [];
  const dates = [...new Set(orders.map((o) => o.due_date))];

  const when = (d: string) =>
    d === today ? 'Hari ini' : d < today ? `Terlewat, ${formatFullDay(d)}` : formatFullDay(d);

  return (
    <>
      <PageHeader
        title="Pesanan"
        description="Snack Box dan pesanan jumlah besar. Pesanan aktif otomatis ikut dihitung di rencana produksi."
        actions={
          <Button icon={<Plus size={18} aria-hidden />} onClick={() => setEditing('new')}>
            Catat pesanan
          </Button>
        }
      />
      <TabBar
        label="Status pesanan"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'active', label: 'Aktif' },
          { key: 'history', label: 'Selesai & batal' },
        ]}
      />
      {error && <ErrorBanner message={error} onRetry={reload} />}
      {loading && !data && <Skeleton className="h-48 w-full" />}
      {data && orders.length === 0 && (
        <EmptyState
          icon={CalendarRange}
          title={tab === 'active' ? 'Tidak ada pesanan aktif' : 'Belum ada riwayat pesanan'}
        />
      )}
      <div className={`flex flex-col gap-6 ${loading ? 'opacity-70' : ''}`}>
        {dates.map((d) => (
          <section key={d} aria-label={when(d)}>
            <h2
              className={`mb-2 font-semibold ${tab === 'active' && d < today ? 'text-danger-600' : 'text-ink-900'}`}
            >
              {tab === 'active' ? when(d) : formatFullDay(d)}
            </h2>
            <ul className="grid gap-3 lg:grid-cols-2">
              {orders
                .filter((o) => o.due_date === d)
                .map((o) => (
                  <li
                    key={o.id}
                    className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-ink-900">
                          {o.title}
                          {o.box_count && `, ${formatNumber(o.box_count)} box`}
                        </p>
                        <p className="text-sm text-ink-500">
                          {o.customer_name}
                          {o.due_time && `, jam ${o.due_time.slice(0, 5)}`}
                        </p>
                      </div>
                      {o.status === 'completed' && <Badge tone="success">Selesai</Badge>}
                      {o.status === 'cancelled' && <Badge tone="danger">Dibatalkan</Badge>}
                    </div>
                    <ul className="text-sm text-ink-900">
                      {o.items.map((i) => (
                        <li key={i.product_id} className="flex justify-between gap-3">
                          <span>{i.product.name}</span>
                          <span className="tabular-nums">{formatNumber(i.qty)}</span>
                        </li>
                      ))}
                    </ul>
                    {o.note && <p className="text-sm text-ink-700">Catatan: {o.note}</p>}
                    {o.cancel_reason && (
                      <p className="text-sm text-ink-700">Alasan batal: {o.cancel_reason}</p>
                    )}
                    <p className="text-sm tabular-nums text-ink-700">
                      <strong className="text-ink-900">{formatRupiah(o.total_price)}</strong>
                      {o.deposit > 0 && `, uang muka ${formatRupiah(o.deposit)}`}
                    </p>
                    {o.status === 'confirmed' && (
                      <div className="mt-auto flex flex-wrap justify-end gap-2">
                        <Button
                          variant="ghost"
                          onClick={() => setActing({ order: o, kind: 'cancel' })}
                        >
                          Batalkan
                        </Button>
                        <Button
                          variant="outline"
                          icon={<Pencil size={16} aria-hidden />}
                          onClick={() => setEditing(o)}
                        >
                          Ubah
                        </Button>
                        {o.due_date <= today && (
                          <Button onClick={() => setActing({ order: o, kind: 'complete' })}>
                            Serahkan
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
      {editing && data && (
        <OrderFormModal
          key={editing === 'new' ? 'new' : editing.id}
          order={editing === 'new' ? null : editing}
          today={today}
          onClose={closeForm}
          onSaved={reload}
        />
      )}
      {acting && (
        <OrderActionModal
          order={acting.order}
          kind={acting.kind}
          onClose={closeAction}
          onDone={reload}
        />
      )}
    </>
  );
}
