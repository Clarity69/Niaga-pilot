import type { IconType } from '../../components/icons';
import type { ReactNode } from 'react';
import { Skeleton } from '../../components/ui/Skeleton';
import { percentChange } from '../../lib/format';

interface Props {
  /** Tidak lagi digambar (angka berdiri sendiri), tetap diterima agar pemanggil tidak berubah. */
  icon?: IconType;
  label: ReactNode;
  value: ReactNode;
  current?: number;
  previous?: number;
  /** Keterangan pengganti perbandingan (mis. untuk stok kritis) */
  footnote?: ReactNode;
  tone?: 'default' | 'danger';
  loading?: boolean;
}

/**
 * Satu sel KPI di dalam strip angka Dashboard: label, angka besar (tabular-nums) dan
 * perbandingan dengan 7 hari sebelumnya. Sel dipisah garis tipis oleh strip pembungkusnya.
 */
export function KpiCard({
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
  return (
    <div className="flex min-w-0 flex-col gap-1 bg-surface p-5">
      <p className="text-sm text-ink-500">{label}</p>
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
            <p className="text-sm text-ink-500">{footnote}</p>
          ) : (
            change !== null && (
              <p className="text-sm text-ink-500">
                <span
                  className={`font-semibold tabular-nums ${up ? 'text-success-600' : down ? 'text-danger-600' : 'text-ink-700'}`}
                >
                  {up ? 'Naik' : down ? 'Turun' : 'Stabil'}{' '}
                  {Math.abs(change).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
                </span>{' '}
                dari 7 hari sebelumnya
              </p>
            )
          )}
        </>
      )}
    </div>
  );
}
