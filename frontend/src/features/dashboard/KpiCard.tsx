import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight } from '../../components/icons';
import { Skeleton } from '../../components/ui/Skeleton';
import { percentChange } from '../../lib/format';

interface Props {
  label: ReactNode;
  value: ReactNode;
  current?: number;
  previous?: number;
  /** Keterangan pengganti perbandingan. */
  footnote?: ReactNode;
  loading?: boolean;
  /** Angka utama halaman: lebih besar dari yang lain. */
  lead?: boolean;
  /** Halaman rincian; labelnya dipakai pembaca layar. */
  href?: string;
  hrefLabel?: string;
}

/** Satu angka usaha: label, nilai, dan perbandingan dengan 7 hari sebelumnya. */
export function KpiCard({
  label,
  value,
  current,
  previous,
  footnote,
  loading,
  lead = false,
  href,
  hrefLabel,
}: Props) {
  const change =
    current !== undefined && previous !== undefined ? percentChange(current, previous) : null;
  const up = change !== null && change > 0.05;
  const down = change !== null && change < -0.05;
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1 text-sm text-ink-500">
        {label}
        {href && (
          <Link
            to={href}
            aria-label={`Buka ${hrefLabel}`}
            title={`Buka ${hrefLabel}`}
            className="-my-3 flex size-11 items-center justify-center rounded-full text-ink-500 hover:text-primary-700"
          >
            <ArrowUpRight size={16} aria-hidden />
          </Link>
        )}
      </p>
      {loading ? (
        <Skeleton className="mt-1 h-12 w-36" />
      ) : (
        <div
          className={lead ? 'mt-1' : 'mt-0.5 flex flex-wrap items-baseline justify-between gap-x-4'}
        >
          <p className={`font-semibold tabular-nums text-ink-900 ${lead ? 'text-3xl' : 'text-xl'}`}>
            {value}
          </p>
          <p className="text-sm text-ink-500">
            {footnote ??
              (change !== null && (
                <>
                  <span
                    className={`font-semibold tabular-nums ${up ? 'text-success-600' : down ? 'text-danger-600' : 'text-ink-700'}`}
                  >
                    {up ? 'Naik' : down ? 'Turun' : 'Stabil'}{' '}
                    {Math.abs(change).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
                  </span>
                  {lead && ' dari 7 hari sebelumnya'}
                </>
              ))}
          </p>
        </div>
      )}
    </div>
  );
}
