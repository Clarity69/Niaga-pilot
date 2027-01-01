import {
  ClipboardList,
  FileText,
  Hand,
  Loader2,
  Package,
  TicketPercent,
} from '../../components/icons';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import type { AgentRunDetail } from '../../lib/types';
import { isActive } from './runStatus';

/** Tampilkan ringkasan agent: baris "- Label: isi" menjadi daftar dengan label tebal. */
function SummaryText({ text }: { text: string }) {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return (
    <ul className="space-y-2 text-sm leading-relaxed text-ink-900">
      {lines.map((line, i) => {
        const body = line.replace(/^[-•*]\s*/, '');
        const m = body.match(/^([^:]{2,40}):\s*(.*)$/);
        return (
          <li key={i} className={line.match(/^[-•*]\s/) ? 'flex gap-2' : ''}>
            {line.match(/^[-•*]\s/) && (
              <span className="text-primary-600" aria-hidden>
                •
              </span>
            )}
            <span>
              {m ? (
                <>
                  <strong>{m[1]}:</strong> {m[2]}
                </>
              ) : (
                body
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

type Artifact = { type: string; id: string };

const ARTIFACT: Record<string, { label: string; to: string; icon: typeof FileText }> = {
  plan: { label: 'Rencana produksi', to: '/produksi', icon: ClipboardList },
  po: { label: 'Draf PO', to: '/supplier', icon: Package },
  promo: { label: 'Draf promo', to: '/produk', icon: TicketPercent },
  pending_action: { label: 'Permintaan persetujuan', to: '/persetujuan', icon: Hand },
  report: { label: 'Laporan', to: '/laporan', icon: FileText },
};

/** Alasan terbaru yang ditulis agent saat mengajukan aksi (berisi temuan dengan angka). */
function latestReason(run: AgentRunDetail): string | null {
  const pending = run.pending_actions.filter((a) => a.status === 'pending');
  return pending.at(-1)?.reason_from_agent ?? null;
}

export function RunSummary({ run }: { run: AgentRunDetail }) {
  const final = run.steps.findLast((s) => s.type === 'final');
  // Satu chip per jenis artefak, dengan jumlahnya
  const counts = new Map<string, number>();
  for (const a of (final?.output?.artifacts as Artifact[] | undefined) ?? []) {
    if (ARTIFACT[a.type]) counts.set(a.type, (counts.get(a.type) ?? 0) + 1);
  }
  const artifacts = [...counts.entries()];

  let body: ReactNode;
  if (run.status === 'failed') {
    body = <ErrorBanner message={run.error ?? 'Agent gagal menyelesaikan instruksi.'} />;
  } else if (isActive(run.status)) {
    body = (
      <p className="flex items-center gap-2 text-sm text-ink-500" aria-live="polite">
        <Loader2 size={16} className="animate-spin text-info-600" aria-hidden />
        {run.status === 'planning'
          ? 'Agent sedang menyusun rencana…'
          : 'Agent sedang menjalankan rencana…'}
      </p>
    );
  } else if (run.summary) {
    body = <SummaryText text={run.summary} />;
  } else if (run.status === 'awaiting_approval' && latestReason(run)) {
    // Di gerbang persetujuan belum ada ringkasan akhir: tampilkan alasan agent mengajukan aksi
    body = <p className="text-sm leading-relaxed text-ink-900">{latestReason(run)}</p>;
  } else {
    body = <p className="text-sm text-ink-500">Belum ada ringkasan.</p>;
  }

  return (
    <section
      className="rounded-2xl border border-border bg-surface p-5"
      aria-labelledby="summary-title"
    >
      <h2 id="summary-title" className="mb-3 text-lg font-semibold text-ink-900">
        {run.status === 'awaiting_approval' ? 'Temuan sementara' : 'Ringkasan'}
      </h2>
      {body}
      {run.status === 'awaiting_approval' && (
        <p className="mt-3 rounded-xl bg-accent-500/10 px-3 py-2 text-sm text-ink-900">
          Agent berhenti di gerbang persetujuan. Putuskan aksi di bawah agar agent melanjutkan
          pekerjaannya.
        </p>
      )}
      {artifacts.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {artifacts.map(([type, count]) => {
            const m = ARTIFACT[type];
            return (
              <Link
                key={type}
                to={m.to}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border px-3 text-sm font-semibold text-ink-900 transition-colors duration-[120ms] hover:border-primary-600 hover:bg-primary-50"
              >
                <m.icon size={14} aria-hidden /> {m.label}
                {count > 1 && <span className="tabular-nums text-ink-500">({count})</span>}
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
