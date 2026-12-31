import { CheckCircle2, Hand, Timer, TriangleAlert } from '../../components/icons';
import { useEffect, useState } from 'react';
import { AgentThinking } from '@/components/application/agent-thinking/agent-thinking';
import { formatNumber } from '../../lib/format';
import type { AgentRunDetail } from '../../lib/types';
import { progressOf } from './planStatus';
import { isActive } from './runStatus';
import { TOOL_LABEL } from './toolMeta';

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Apa yang sedang dikerjakan agent saat ini, dalam satu kalimat. */
function activity(run: AgentRunDetail): string {
  if (run.status === 'planning') return 'Menyusun rencana dari instruksi Anda…';
  if (run.status === 'awaiting_approval') return 'Menunggu keputusan Anda pada aksi di bawah.';
  if (run.status === 'completed') return 'Selesai.';
  if (run.status === 'failed') return 'Berhenti karena kendala.';
  const open = [...run.steps].reverse().find((s) => s.type === 'tool_call');
  const finished = open && run.steps.some((s) => s.type === 'tool_result' && s.idx > open.idx);
  if (open && !finished)
    return `Menjalankan: ${TOOL_LABEL[open.tool_name ?? ''] ?? open.tool_name}…`;
  return 'Membaca hasil dan menentukan langkah berikutnya…';
}

/**
 * Bilah kemajuan run: langkah selesai dari total rencana, waktu berjalan, dan aktivitas saat ini.
 * Membuat kerja agent "terlihat" (pola plan visibility pada UX agentic).
 */
export function RunProgress({ run }: { run: AgentRunDetail }) {
  const active = isActive(run.status);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);

  const { done, total } = progressOf(run);
  const last = run.steps.at(-1)?.created_at ?? run.updated_at;
  const end = active ? now : new Date(last).getTime();
  const elapsed = end - new Date(run.created_at).getTime();
  const pct = total ? Math.round((done / total) * 100) : run.status === 'completed' ? 100 : 0;
  const tone =
    run.status === 'failed'
      ? 'bg-danger-600'
      : run.status === 'awaiting_approval'
        ? 'bg-accent-500'
        : run.status === 'completed'
          ? 'bg-success-600'
          : 'bg-primary-600';
  const Icon =
    run.status === 'completed'
      ? CheckCircle2
      : run.status === 'failed'
        ? TriangleAlert
        : run.status === 'awaiting_approval'
          ? Hand
          : Timer;

  return (
    <div className="rounded-2xl border border-border bg-surface p-4" aria-live="polite">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
        {active && run.status !== 'awaiting_approval' ? (
          <AgentThinking variant="wave" tone="primary" label={activity(run)} showTimer={false} />
        ) : (
          <p className="flex items-center gap-2 font-medium text-ink-900">
            <Icon size={16} className="text-ink-500" aria-hidden />
            {activity(run)}
          </p>
        )}
        <p className="flex items-center gap-3 text-xs tabular-nums text-ink-500">
          {total > 0 && (
            <span>
              Langkah {formatNumber(done)} dari {formatNumber(total)}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Timer size={13} aria-hidden /> {clock(elapsed)}
          </span>
        </p>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-canvas"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Kemajuan agent"
      >
        <div
          className={`h-full w-full origin-left rounded-full transition-transform duration-500 ease-out ${tone}`}
          style={{ transform: `scaleX(${Math.max(pct, active ? 6 : 0) / 100})` }}
        />
      </div>
    </div>
  );
}
