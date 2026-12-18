import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '../../components/ui/Card';
import { Skeleton } from '../../components/ui/Skeleton';
import { percentChange } from '../../lib/format';

interface Props {
  icon: LucideIcon;
  label: ReactNode;
  value: ReactNode;
  current?: number;
  previous?: number;
  /** Keterangan pengganti perbandingan (mis. untuk stok kritis) */
  footnote?: ReactNode;
  tone?: 'default' | 'danger';
  loading?: boolean;
}

/** Kartu KPI: angka besar (text-3xl, tabular-nums) + perbandingan dengan periode sebelumnya. */
export function KpiCard({
  icon: Icon,
  label,
  value,
  current,
  previous,
  footnote,
  tone = 'default',
  loading,
}: Props) {
  const change =
    current !== undefined && previous !== undefined ? percentChange(current, previous) : null;
  const up = change !== null && change > 0.05;
  const down = change !== null && change < -0.05;
  const Trend = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-ink-500">{label}</span>
        <span
          className={`rounded-xl p-2 ${tone === 'danger' ? 'bg-danger-600/10 text-danger-600' : 'bg-primary-50 text-primary-600'}`}
        >
          <Icon size={18} aria-hidden />
        </span>
      </div>
      {loading ? (
        <>
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-4 w-40" />
        </>
      ) : (
        <>
          <p
            className={`text-3xl font-bold tabular-nums ${tone === 'danger' ? 'text-danger-600' : 'text-ink-900'}`}
          >
            {value}
          </p>
          {footnote ? (
            <p className="text-xs text-ink-500">{footnote}</p>
          ) : (
            change !== null && (
              <p
                className={`flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs font-semibold ${up ? 'text-success-600' : down ? 'text-danger-600' : 'text-ink-500'}`}
              >
                <Trend size={14} className="shrink-0" aria-hidden />
                <span className="whitespace-nowrap tabular-nums">
                  {up ? 'Naik' : down ? 'Turun' : 'Stabil'}{' '}
                  {Math.abs(change).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
                </span>
                <span className="font-normal text-ink-500">vs 7 hari sebelumnya</span>
              </p>
            )
          )}
        </>
      )}
    </Card>
  );
}
