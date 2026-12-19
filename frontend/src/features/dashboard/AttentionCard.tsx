import { Bot, Hand } from '../../components/icons';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/useAuth';
import { Skeleton } from '../../components/ui/Skeleton';
import { Term } from '../../components/ui/Term';
import { formatNumber, formatRupiahShort, percentChange } from '../../lib/format';
import type { AnalyticsSummary, StockoutRow } from '../../lib/types';
import { usePending } from '../approvals/pending-context';
import { AskAgentCard } from './AskAgentCard';

const ASK_WHY = 'Kenapa penjualan minggu ini turun, dan apa yang harus aku lakukan?';
const ASK_RESTOCK = 'Produk apa yang perlu segera direstok? Siapkan draf PO-nya.';

type Finding = {
  key: string;
  figure: string;
  tone: 'danger' | 'accent' | 'success';
  label: ReactNode;
  detail: ReactNode;
};

const FIGURE_TONE = {
  danger: 'text-danger-600',
  accent: 'text-accent-700',
  success: 'text-success-600',
} as const;

/**
 * Brief di puncak Dashboard: temuan terpenting minggu ini (angka yang sama dengan KPI)
 * di kiri, dan satu langkah berikutnya di kanan. Pola saran proaktif seperti Shopify
 * Sidekick, tetapi pemilik yang menekan tombol: agent tidak berjalan otomatis.
 */
export function AttentionCard({
  summary,
  stock,
}: {
  summary?: AnalyticsSummary;
  stock?: StockoutRow[];
}) {
  const { isOwner } = useAuth();
  const { count } = usePending();

  if (!summary || !stock) return <Skeleton className="mb-6 h-64 w-full rounded-2xl" />;

  const change = percentChange(Number(summary.revenue), Number(summary.revenue_prev));
  const empty = stock.filter((r) => r.status === 'habis');
  const low = stock.filter((r) => r.status === 'kritis');
  const findings: Finding[] = [];

  if (change !== null && change <= -10) {
    findings.push({
      key: 'down',
      figure: `${formatNumber(Math.abs(change))}%`,
      tone: 'danger',
      label: 'Omzet 7 hari turun',
      detail: (
        <>
          {formatRupiahShort(Number(summary.revenue))} dibanding{' '}
          {formatRupiahShort(Number(summary.revenue_prev))} minggu sebelumnya
        </>
      ),
    });
  } else if (change !== null && change >= 10) {
    findings.push({
      key: 'up',
      figure: `${formatNumber(change)}%`,
      tone: 'success',
      label: 'Omzet 7 hari naik',
      detail: 'dibanding minggu sebelumnya',
    });
  }
  if (empty.length) {
    findings.push({
      key: 'empty',
      figure: formatNumber(empty.length),
      tone: 'danger',
      label: 'Produk habis',
      detail: empty.map((r) => r.name).join(', '),
    });
  }
  if (low.length) {
    findings.push({
      key: 'low',
      figure: formatNumber(low.length),
      tone: 'accent',
      label: 'Produk hampir habis',
      detail: low
        .slice(0, 3)
        .map((r) => r.name)
        .join(', '),
    });
  }

  const ok =
    findings.length === 0 || (change !== null && change > 0 && !empty.length && !low.length);
  const ask = change !== null && change <= -10 ? ASK_WHY : ASK_RESTOCK;

  return (
    <section
      aria-labelledby="attention-title"
      className="mb-6 grid overflow-hidden rounded-2xl border border-border bg-surface lg:grid-cols-12"
    >
      <div className="p-5 sm:p-6 lg:col-span-8">
        <h2 id="attention-title" className="text-xl font-bold text-ink-900">
          {ok ? 'Penjualan dan stok dalam kondisi baik' : 'Perlu perhatian minggu ini'}
        </h2>
        {findings.length > 0 && (
          <dl className="mt-5 grid gap-y-5 sm:grid-cols-3 sm:divide-x sm:divide-border">
            {findings.map((f, i) => (
              <div
                key={f.key}
                className={`flex min-w-0 flex-col ${i > 0 ? 'sm:pl-5' : ''} sm:pr-5`}
              >
                <dt className="order-2 mt-1 text-sm font-semibold text-ink-900">{f.label}</dt>
                <dd className={`order-1 text-3xl font-bold tabular-nums ${FIGURE_TONE[f.tone]}`}>
                  {f.figure}
                </dd>
                <dd className="order-3 mt-0.5 text-sm text-ink-500">{f.detail}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <div className="flex flex-col justify-center gap-2 border-t border-border bg-well p-5 sm:p-6 lg:col-span-4 lg:border-t-0 lg:border-l">
        <div className="flex flex-col gap-2">
          {isOwner && !ok && (
            <Link
              to={`/agent?instruksi=${encodeURIComponent(ask)}`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 text-sm font-semibold text-on-primary transition-colors duration-[120ms] hover:bg-primary-700"
            >
              <Bot size={16} aria-hidden />
              <span>
                Minta <Term>agent</Term> menangani
              </span>
            </Link>
          )}
          {count > 0 && (
            <Link
              to="/persetujuan"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-accent-500 bg-surface px-4 text-sm font-semibold text-ink-900 transition-colors duration-[120ms] hover:bg-accent-500/10"
            >
              <Hand size={16} className="text-accent-700" aria-hidden />
              <span>Tinjau {formatNumber(count)} aksi menunggu persetujuan</span>
            </Link>
          )}
          {!isOwner && !ok && count === 0 && (
            <p className="text-sm text-ink-500">
              Pemilik usaha dapat meminta <Term>agent</Term> menganalisis dan menyiapkan restok.
            </p>
          )}
        </div>
      </div>
      <div className="border-t border-border p-5 sm:px-6 lg:col-span-12">
        <AskAgentCard />
      </div>
    </section>
  );
}
