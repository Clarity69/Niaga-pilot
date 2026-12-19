import { ArrowDownLeft, ArrowUpRight, SlidersHorizontal } from '../../components/icons';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Modal } from '../../components/ui/Modal';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useApi } from '../../hooks/useApi';
import { formatDateTime, formatNumber } from '../../lib/format';
import { MOVEMENT_LABEL } from '../../lib/labels';
import type { Product, StockMovement } from '../../lib/types';

const ICON = { in: ArrowDownLeft, out: ArrowUpRight, adjust: SlidersHorizontal };
const TONE = { in: 'text-success-600', out: 'text-danger-600', adjust: 'text-info-600' };

/** Riwayat mutasi stok satu produk (50 terakhir). */
export function MovementHistoryModal({
  product,
  onClose,
}: {
  product: Product | null;
  onClose: () => void;
}) {
  const { data, error, loading, reload } = useApi<{ data: StockMovement[] }>(
    product ? `/api/products/${product.id}/movements?limit=50` : null,
  );
  return (
    <Modal
      open={!!product}
      onClose={onClose}
      title={`Riwayat stok · ${product?.name ?? ''}`}
      size="lg"
    >
      {loading && <TableSkeleton rows={5} />}
      {error && <ErrorBanner message={error} onRetry={reload} />}
      {!loading &&
        !error &&
        data &&
        (data.data.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-500">Belum ada mutasi stok.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.data.map((m) => {
              const Icon = ICON[m.type];
              const sign = m.type === 'in' ? '+' : m.type === 'out' ? '−' : m.qty > 0 ? '+' : '';
              return (
                <li key={m.id} className="flex items-center gap-3 py-3 text-sm">
                  <span className={`rounded-full bg-canvas p-2 ${TONE[m.type]}`}>
                    <Icon size={16} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink-900">
                      {MOVEMENT_LABEL[m.type]}{' '}
                      {m.note && <span className="font-normal text-ink-500">· {m.note}</span>}
                    </p>
                    <p className="text-xs text-ink-500">{formatDateTime(m.created_at)}</p>
                  </div>
                  <span className={`font-semibold tabular-nums ${TONE[m.type]}`}>
                    {sign}
                    {formatNumber(Math.abs(m.qty))}
                  </span>
                </li>
              );
            })}
          </ul>
        ))}
    </Modal>
  );
}
