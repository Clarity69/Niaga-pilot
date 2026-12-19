import { AlertTriangle, CheckCircle2, XCircle } from '../../components/icons';
import { formatNumber } from '../../lib/format';

/**
 * Stok vs minimum sebagai progress bar (DESIGN.md §4). Status juga ditulis dengan ikon + teks,
 * tidak hanya warna (aksesibilitas).
 */
export function StockBar({ stock, min, unit }: { stock: number; min: number; unit: string }) {
  const status = stock === 0 ? 'habis' : stock <= min ? 'kritis' : 'aman';
  const pct = min > 0 ? Math.min(100, (stock / (min * 2)) * 100) : 100;
  const color = { habis: 'bg-danger-600', kritis: 'bg-accent-500', aman: 'bg-success-600' }[status];
  const Icon = { habis: XCircle, kritis: AlertTriangle, aman: CheckCircle2 }[status];
  const text = { habis: 'text-danger-600', kritis: 'text-accent-700', aman: 'text-success-600' }[
    status
  ];
  return (
    <div className="min-w-36">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="tabular-nums font-semibold text-ink-900">
          {formatNumber(stock)} <span className="font-normal text-ink-500">{unit}</span>
        </span>
        <span className={`inline-flex items-center gap-1 font-semibold ${text}`}>
          <Icon size={12} aria-hidden />{' '}
          {status === 'aman' ? 'Aman' : status === 'kritis' ? 'Kritis' : 'Habis'}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-canvas" aria-hidden>
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${Math.max(pct, stock > 0 ? 4 : 0)}%` }}
        />
      </div>
      <p className="mt-0.5 text-[11px] text-ink-500 tabular-nums">min. {formatNumber(min)}</p>
    </div>
  );
}
