import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '../../components/ui/Badge';
import { formatNumber } from '../../lib/format';
import type { StockoutRow, StockoutStatus } from '../../lib/types';

const STATUS: Record<
  Exclude<StockoutStatus, 'aman'>,
  { label: string; tone: 'danger' | 'accent' | 'info'; icon: typeof XCircle }
> = {
  habis: { label: 'Habis', tone: 'danger', icon: XCircle },
  kritis: { label: 'Kritis', tone: 'accent', icon: AlertTriangle },
  segera_habis: { label: 'Segera habis', tone: 'info', icon: Clock },
};

/** Daftar produk yang stoknya habis/kritis/diperkirakan habis ≤3 hari, beserta perkiraan hari tersisa. */
export function CriticalStockList({ rows }: { rows: StockoutRow[] }) {
  const items = rows.filter((r) => r.status !== 'aman').slice(0, 6);
  if (items.length === 0) {
    return (
      <p className="flex items-center gap-2 py-6 text-sm text-success-600">
        <CheckCircle2 size={18} aria-hidden /> Semua stok aman.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border">
      {items.map((r) => {
        const s = STATUS[r.status as Exclude<StockoutStatus, 'aman'>];
        return (
          <li key={r.product_id} className="flex items-center gap-3 py-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink-900">{r.name}</p>
              <p className="text-xs text-ink-500 tabular-nums">
                Stok {formatNumber(r.stock)} {r.unit} (min. {formatNumber(r.min_stock)}) · laku ±
                {formatNumber(Number(r.avg_daily))}/hari
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <Badge tone={s.tone}>
                <s.icon size={12} aria-hidden /> {s.label}
              </Badge>
              {r.days_left !== null && r.stock > 0 && (
                <span className="text-xs text-ink-500 tabular-nums">
                  ±{formatNumber(Number(r.days_left))} hari lagi
                </span>
              )}
            </div>
          </li>
        );
      })}
      <li className="pt-3">
        <Link
          to="/produk"
          className="text-sm font-semibold text-primary-600 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
        >
          Lihat semua produk
        </Link>
      </li>
    </ul>
  );
}
