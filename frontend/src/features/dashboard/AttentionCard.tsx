import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Hand,
  PackageX,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/useAuth';
import { Skeleton } from '../../components/ui/Skeleton';
import { Term } from '../../components/ui/Term';
import { formatNumber, formatRupiahShort, percentChange } from '../../lib/format';
import type { AnalyticsSummary, StockoutRow } from '../../lib/types';
import { usePending } from '../approvals/pending-context';

const ASK_WHY = 'Kenapa penjualan minggu ini turun, dan apa yang harus aku lakukan?';
const ASK_RESTOCK = 'Produk apa yang perlu segera direstok? Siapkan draf PO-nya.';

type Insight = { icon: ReactNode; text: ReactNode };

/**
 * Kartu "Perlu perhatian" di puncak Dashboard: merangkum masalah terpenting dari angka
 * yang sama dengan KPI, lalu menawarkan satu langkah berikutnya (minta agent menangani /
 * tinjau persetujuan). Pola saran proaktif seperti Shopify Sidekick, tetapi tetap pemilik
 * yang menekan tombol — agent tidak berjalan otomatis.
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

  if (!summary || !stock) return <Skeleton className="mb-6 h-40 w-full rounded-2xl" />;

  const change = percentChange(Number(summary.revenue), Number(summary.revenue_prev));
  const empty = stock.filter((r) => r.status === 'habis');
  const low = stock.filter((r) => r.status === 'kritis');
  const insights: Insight[] = [];

  if (change !== null && change <= -10) {
    insights.push({
      icon: <TrendingDown size={18} aria-hidden />,
      text: (
        <>
          Omzet 7 hari turun <strong>{formatNumber(Math.abs(change))}%</strong> (
          {formatRupiahShort(Number(summary.revenue))} vs{' '}
          {formatRupiahShort(Number(summary.revenue_prev))}).
        </>
      ),
    });
  } else if (change !== null && change >= 10) {
    insights.push({
      icon: <TrendingUp size={18} aria-hidden />,
      text: (
        <>
          Omzet 7 hari naik <strong>{formatNumber(change)}%</strong> dibanding minggu sebelumnya.
        </>
      ),
    });
  }
  if (empty.length) {
    insights.push({
      icon: <PackageX size={18} aria-hidden />,
      text: (
        <>
          <strong>{formatNumber(empty.length)} produk habis</strong>:{' '}
          {empty.map((r) => r.name).join(', ')}.
        </>
      ),
    });
  }
  if (low.length) {
    insights.push({
      icon: <PackageX size={18} aria-hidden />,
      text: (
        <>
          <strong>{formatNumber(low.length)} produk hampir habis</strong>:{' '}
          {low
            .slice(0, 3)
            .map((r) => r.name)
            .join(', ')}
          .
        </>
      ),
    });
  }

  const ok =
    insights.length === 0 || (change !== null && change > 0 && !empty.length && !low.length);
  const ask = change !== null && change <= -10 ? ASK_WHY : ASK_RESTOCK;

  return (
    <section
      aria-labelledby="attention-title"
      className="mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-primary-700 via-primary-600 to-primary-700 text-white shadow-sm"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">
            {ok ? <CheckCircle2 size={14} aria-hidden /> : <Bot size={14} aria-hidden />}
            {ok ? 'Kondisi usaha' : 'Perlu perhatian minggu ini'}
          </p>
          <h2 id="attention-title" className="text-lg font-bold sm:text-xl">
            {ok ? 'Penjualan dan stok dalam kondisi baik.' : 'Ada yang perlu ditangani.'}
          </h2>
          {insights.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-sm text-white/90">
              {insights.map((i, k) => (
                <li key={k} className="flex items-start gap-2">
                  <span className="mt-0.5 shrink-0 text-accent-500">{i.icon}</span>
                  <span>{i.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
          {count > 0 && (
            <Link
              to="/persetujuan"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent-500 px-4 text-sm font-semibold text-ink-900 hover:bg-accent-500/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Hand size={16} aria-hidden />
              <span>Tinjau {formatNumber(count)} aksi menunggu persetujuan</span>
            </Link>
          )}
          {isOwner && !ok && (
            <Link
              to={`/agent?instruksi=${encodeURIComponent(ask)}`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Bot size={16} aria-hidden />
              <span>
                Minta <Term>agent</Term> menangani
              </span>
              <ArrowRight size={16} aria-hidden />
            </Link>
          )}
          {!isOwner && !ok && count === 0 && (
            <p className="max-w-xs text-xs text-white/80">
              Pemilik usaha dapat meminta <Term>agent</Term> menganalisis dan menyiapkan restok.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
