import { CheckCircle2, Circle, Hand, Loader2, RefreshCw, TriangleAlert } from 'lucide-react';
import type { AgentRunDetail, PlanStep } from '../../lib/types';
import { TOOL_LABEL } from './toolMeta';

type Status = 'waiting' | 'running' | 'done' | 'error' | 'approval';

const ICON: Record<Status, { icon: typeof Circle; className: string; label: string }> = {
  waiting: { icon: Circle, className: 'text-ink-500', label: 'menunggu' },
  running: { icon: Loader2, className: 'animate-spin text-info-600', label: 'berjalan' },
  done: { icon: CheckCircle2, className: 'text-success-600', label: 'selesai' },
  error: { icon: TriangleAlert, className: 'text-danger-600', label: 'gagal' },
  approval: { icon: Hand, className: 'text-accent-700', label: 'butuh persetujuan' },
};

/** Status langkah rencana diturunkan dari langkah tool yang benar-benar dijalankan. */
function statusOf(step: PlanStep, run: AgentRunDetail): Status {
  if (run.status === 'completed') return 'done';
  if (!step.tool) return 'waiting';
  const calls = run.steps.filter((s) => s.tool_name === step.tool && s.type === 'tool_call');
  const results = run.steps.filter((s) => s.tool_name === step.tool && s.type === 'tool_result');
  const waiting = run.steps.some(
    (s) =>
      s.type === 'approval_request' &&
      s.tool_name === step.tool &&
      run.pending_actions.some(
        (a) => a.id === s.output?.pending_action_id && a.status === 'pending',
      ),
  );
  if (waiting) return 'approval';
  if (calls.length > results.length) return 'running';
  if (results.length) return results.some((r) => r.status === 'ok') ? 'done' : 'error';
  return 'waiting';
}

export function PlanPanel({ run }: { run: AgentRunDetail }) {
  const plan = run.plan ?? [];
  const revisions = run.steps.filter(
    (s) => s.type === 'reasoning' && s.output?.message === 'Rencana diperbarui',
  );
  const latest = revisions.at(-1);
  return (
    <section aria-labelledby="plan-title">
      <h2 id="plan-title" className="mb-3 flex items-center gap-2 font-semibold text-ink-900">
        Rencana
        {latest && (
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-500/15 px-2 py-0.5 text-xs font-semibold text-accent-700">
            <RefreshCw size={12} aria-hidden /> Rencana diperbarui
          </span>
        )}
      </h2>
      {latest && (
        <p className="animate-enter mb-3 rounded-xl border border-accent-500/40 bg-accent-500/5 px-3 py-2 text-sm text-ink-900">
          <span className="font-semibold">Alasan: </span>
          {String(latest.output?.reason ?? '')}
        </p>
      )}
      {plan.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-ink-500">
          <Loader2 size={16} className="animate-spin" aria-hidden /> Agent sedang menyusun rencana…
        </p>
      ) : (
        <ol className="space-y-2">
          {plan.map((step) => {
            const st = statusOf(step, run);
            const I = ICON[st];
            return (
              <li key={`${step.step}-${step.goal}`} className="animate-enter flex gap-3 text-sm">
                <I.icon
                  size={18}
                  className={`mt-0.5 shrink-0 ${I.className}`}
                  aria-label={I.label}
                />
                <div>
                  <p className="text-ink-900">
                    <span className="font-semibold tabular-nums">{step.step}.</span> {step.goal}
                  </p>
                  {step.tool && (
                    <p className="text-xs text-ink-500">
                      {TOOL_LABEL[step.tool] ?? step.tool} ·{' '}
                      <code className="font-mono">{step.tool}</code>
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
