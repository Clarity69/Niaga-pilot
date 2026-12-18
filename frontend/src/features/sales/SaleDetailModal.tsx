import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Modal } from '../../components/ui/Modal';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useApi } from '../../hooks/useApi';
import { formatDateTime, formatNumber, formatRupiah } from '../../lib/format';
import { CHANNEL_LABEL } from '../../lib/labels';
import type { SaleDetail } from '../../lib/types';

export function SaleDetailModal({
  saleId,
  onClose,
}: {
  saleId: string | null;
  onClose: () => void;
}) {
  const { data, error, loading, reload } = useApi<{ data: SaleDetail }>(
    saleId ? `/api/sales/${saleId}` : null,
  );
  const sale = data?.data;
  return (
    <Modal open={!!saleId} onClose={onClose} title="Detail transaksi">
      {loading && <TableSkeleton rows={4} />}
      {error && <ErrorBanner message={error} onRetry={reload} />}
      {!loading && sale && (
        <div className="flex flex-col gap-4 text-sm">
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dt className="text-xs text-ink-500">Waktu</dt>
              <dd className="font-medium">{formatDateTime(sale.created_at)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Saluran</dt>
              <dd className="font-medium">{CHANNEL_LABEL[sale.channel]}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-ink-500">Pelanggan</dt>
              <dd className="font-medium">
                {sale.customer
                  ? `${sale.customer.name}${sale.customer.area ? ` · ${sale.customer.area}` : ''}`
                  : 'Pembeli umum'}
              </dd>
            </div>
          </dl>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {sale.sale_items.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <div>
                  <p className="font-medium">{i.product.name}</p>
                  <p className="text-xs text-ink-500 tabular-nums">
                    {formatNumber(i.qty)} {i.product.unit} × {formatRupiah(Number(i.price))}
                  </p>
                </div>
                <span className="font-semibold tabular-nums">
                  {formatRupiah(Number(i.price) * i.qty)}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex justify-between rounded-xl bg-canvas px-4 py-3 text-base font-bold">
            <span>Total</span>
            <span className="tabular-nums">{formatRupiah(Number(sale.total))}</span>
          </div>
        </div>
      )}
    </Modal>
  );
}
