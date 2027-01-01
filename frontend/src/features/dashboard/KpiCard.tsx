import { ArrowUpRight, type IconType } from '../../components/icons';
import { Link } from 'react-router';
import type { ReactNode } from 'react';
import { Skeleton } from '../../components/ui/Skeleton';
import { percentChange } from '../../lib/format';
import { Sparkline } from './Sparkline';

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
  /** Sel utama: latar teal penuh, jadi titik pertama yang dibaca di strip KPI. */
  emphasis?: boolean;
  /** Tautan ke halaman rinciannya (tombol panah di pojok kanan atas). */
  href?: string;
  /** Nama halaman tujuan untuk label tombol panah, mis. "Penjualan". */
  hrefLabel?: string;
  /** Nilai harian, terlama dulu, untuk grafik mini di kaki sel. */
  series?: number[];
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
  emphasis = false,
  href,
  hrefLabel,
  series,
}: Props) {
  const change =
    current !== undefined && previous !== undefined ? percentChange(current, previous) : null;
  const up = change !== null && change > 0.05;
  const down = change !== null && change < -0.05;
  // Di atas teal, hijau/merah tidak terbaca: semua teks memakai on-primary, dan arah
  // perubahan tetap jelas dari kata "Naik"/"Turun".
  const muted = emphasis ? 'text-on-primary' : 'text-ink-500';
  const changeTone = emphasis
    ? 'text-on-primary'
    : up
      ? 'text-success-600'
      : down
        ? 'text-danger-600'
        : 'text-ink-700';
  return (
    <div
      className={`relative flex min-w-0 flex-col gap-1 p-5 ${emphasis ? 'bg-primary-600 text-on-primary' : 'bg-surface'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={`text-sm ${emphasis ? 'font-medium text-on-primary' : 'text-ink-500'}`}>
          {label}
        </p>
        {href && (
          <Link
            to={href}
            aria-label={`Buka ${hrefLabel ?? 'rincian'}`}
            title={`Buka ${hrefLabel ?? 'rincian'}`}
            className={`group -mr-2 -mt-2 flex min-h-11 min-w-11 items-center justify-center rounded-full transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              emphasis
                ? 'text-on-primary hover:bg-on-primary/15 active:bg-on-primary/25'
                : 'text-ink-500 hover:bg-well hover:text-ink-900 active:bg-border'
            }`}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full ring-1 ring-current">
              <ArrowUpRight
                size={16}
                aria-hidden
                className="transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none"
              />
            </span>
          </Link>
        )}
      </div>
      {loading ? (
        <>
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-4 w-40" />
        </>
      ) : (
        <>
          <p
            className={`text-3xl font-bold tabular-nums ${
              emphasis ? 'text-on-primary' : tone === 'danger' ? 'text-danger-600' : 'text-ink-900'
            }`}
          >
            {value}
          </p>
          {footnote ? (
            <p className={`text-sm ${muted}`}>{footnote}</p>
          ) : (
            change !== null && (
              <p className={`text-sm ${muted}`}>
                <span className={`font-semibold tabular-nums ${changeTone}`}>
                  {up ? 'Naik' : down ? 'Turun' : 'Stabil'}{' '}
                  {Math.abs(change).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
                </span>{' '}
                dari 7 hari sebelumnya
              </p>
            )
          )}
          {series && series.length > 1 && (
            <Sparkline
              series={series}
              className={emphasis ? 'text-on-primary' : 'text-primary-600'}
            />
          )}
        </>
      )}
    </div>
  );
}
