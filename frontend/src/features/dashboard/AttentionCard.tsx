import { Bot, Hand } from '../../components/icons';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/useAuth';
import { Skeleton } from '../../components/ui/Skeleton';
import { Term } from '../../components/ui/Term';
import { formatNumber, percentChange } from '../../lib/format';
import type { AnalyticsSummary, StockoutRow } from '../../lib/types';
import { usePending } from '../approvals/pending-context';
import { AskAgentCard } from './AskAgentCard';

const ASK_WHY = 'Kenapa penjualan minggu ini turun, dan apa yang harus aku lakukan?';
const ASK_RESTOCK = 'Produk apa yang perlu segera direstok? Siapkan draf PO-nya.';

/** "a", "a dan b", "a, b dan c" */
function joinId(parts: string[]) {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} dan ${parts[parts.length - 1]}`;
}

/**
 * Kartu "minggu ini" di puncak Dashboard: satu kalimat status, satu langkah berikutnya di
 * kanan judul, lalu angka KPI (children) dan saran pertanyaan untuk agent. Angka tidak
 * diulang di kalimat dan di KPI; kalimat hanya merangkum apa yang perlu ditangani.
 * Pola saran proaktif seperti Shopify Sidekick, tetapi pemilik yang menekan tombol.
 */
export function AttentionCard({
  summary,
  stock,
  failed = false,
  children,
}: {
  summary?: AnalyticsSummary;
  stock?: StockoutRow[];
  /** Data gagal dimuat (pesan galat tampil di atas): jangan tampilkan kerangka memuat. */
  failed?: boolean;
  children: ReactNode;
}) {
  const { isOwner } = useAuth();
  const { count } = usePending();
  const ready = !!summary && !!stock;

  const change = summary
    ? percentChange(Number(summary.revenue), Number(summary.revenue_prev))
    : null;
  const empty = stock?.filter((r) => r.status === 'habis').length ?? 0;
  const low = stock?.filter((r) => r.status === 'kritis').length ?? 0;
  const down = change !== null && change <= -10;

  const stockIssues: string[] = [];
  if (empty) stockIssues.push(`${formatNumber(empty)} produk habis`);
  if (low) stockIssues.push(`${formatNumber(low)} produk hampir habis`);
  const ok = !down && stockIssues.length === 0;
  const parts: string[] = [];
  if (down)
    parts.push(
      `Omzet 7 hari turun ${formatNumber(Math.abs(change))}% dibanding minggu sebelumnya.`,
    );
  else if (change !== null && change >= 10)
    parts.push(`Omzet 7 hari naik ${formatNumber(change)}% dibanding minggu sebelumnya.`);
  if (stockIssues.length) parts.push(`Stok: ${joinId(stockIssues)}.`);
  else parts.push('Semua stok aman.');
  const sentence = parts.join(' ');
  const ask = down ? ASK_WHY : ASK_RESTOCK;

  return (
    <section
      aria-labelledby="attention-title"
      className="mb-6 overflow-hidden rounded-2xl border border-border bg-surface"
    >
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <h2 id="attention-title" className="text-lg font-semibold text-ink-900">
            {!ready ? 'Minggu ini' : ok ? 'Kondisi minggu ini baik' : 'Perlu perhatian minggu ini'}
          </h2>
          {ready ? (
            <p className="mt-1 text-sm text-ink-500">{sentence}</p>
          ) : (
            !failed && <Skeleton className="mt-2 h-4 w-72 max-w-full" />
          )}
        </div>
        {ready && (
          <div className="flex shrink-0 flex-wrap gap-2">
            {count > 0 && (
              <Link
                to="/persetujuan"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-accent-500 bg-surface px-4 text-sm font-semibold text-ink-900 transition-colors duration-[120ms] hover:bg-accent-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Hand size={16} className="text-accent-700" aria-hidden />
                <span>Tinjau {formatNumber(count)} aksi</span>
              </Link>
            )}
            {isOwner && !ok && (
              <Link
                to={`/agent?instruksi=${encodeURIComponent(ask)}`}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 text-sm font-semibold text-on-primary transition-colors duration-[120ms] hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
              >
                <Bot size={16} aria-hidden />
                <span>
                  Minta <Term>agent</Term> menangani
                </span>
              </Link>
            )}
          </div>
        )}
      </div>

      {children}

      <div className="border-t border-border p-5 sm:px-6">
        <AskAgentCard />
      </div>
    </section>
  );
}
