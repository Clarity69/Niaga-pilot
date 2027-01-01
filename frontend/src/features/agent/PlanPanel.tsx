import { useId, useState } from 'react';
import { ChevronRight, ClipboardList, RefreshCw } from '../../components/icons';
import type { AgentRunDetail } from '../../lib/types';
import { planStatuses, type StepStatus } from './planStatus';
import { TOOL_LABEL } from './toolMeta';

/*
 * Struktur diadaptasi dari "Agent Todo List" (beui.dev, via 21st.dev/@starc007/components/todo-list):
 * kepala yang bisa dilipat dengan hitungan selesai/total, tanda status melingkar yang berganti bentuk,
 * dan langkah selesai yang meredup. Warna, ukuran, dan bahasa mengikuti docs/DESIGN.md.
 * Tanpa pustaka animasi: hanya transform/opacity/stroke lewat CSS, dimatikan oleh prefers-reduced-motion.
 */

const LABEL: Record<StepStatus, string> = {
  waiting: 'menunggu',
  running: 'berjalan',
  done: 'selesai',
  error: 'gagal',
  approval: 'butuh persetujuan',
};

const TONE: Record<StepStatus, string> = {
  waiting: 'text-ink-500',
  running: 'text-info-600',
  done: 'text-success-600',
  error: 'text-danger-600',
  approval: 'text-accent-700',
};

const TEXT: Record<StepStatus, string> = {
  waiting: 'text-ink-500',
  running: 'font-semibold text-ink-900',
  done: 'text-ink-500',
  error: 'text-ink-900',
  approval: 'font-semibold text-ink-900',
};

const draw = 'transition-[stroke-dashoffset,opacity] duration-200 ease-out';

/** Tanda status: lingkaran putus-putus (menunggu), busur berputar (berjalan), centang, silang, atau tanda seru. */
function StatusMark({ status }: { status: StepStatus }) {
  const on = (s: StepStatus) => (status === s ? 1 : 0);
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={`size-5 shrink-0 overflow-visible transition-colors duration-200 ${TONE[status]}`}
    >
      {/* Cincin dasar: putus-putus saat menunggu, tipis saat berjalan, berisi tipis saat selesai/gagal */}
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="currentColor"
        fillOpacity={status === 'waiting' || status === 'running' ? 0 : 0.12}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray={status === 'waiting' ? '2 3' : undefined}
        strokeLinecap="round"
        opacity={status === 'running' ? 0.25 : 1}
      />
      {/* Busur berjalan */}
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray="0.3 1"
        opacity={on('running')}
        className={status === 'running' ? 'origin-center animate-spin' : ''}
        style={{ transformBox: 'fill-box' }}
      />
      <path
        d="M7.5 12.25 10.5 15.25 16.75 8.75"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray="1"
        strokeDashoffset={1 - on('done')}
        opacity={on('done')}
        className={draw}
      />
      <path
        d="M8.5 8.5 15.5 15.5M15.5 8.5 8.5 15.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray="1"
        strokeDashoffset={1 - on('error')}
        opacity={on('error')}
        className={draw}
      />
      <path
        d="M12 7.5v5.5M12 16.25v.25"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        opacity={on('approval')}
        className="transition-opacity duration-200"
      />
    </svg>
  );
}

export function PlanPanel({ run }: { run: AgentRunDetail }) {
  const [open, setOpen] = useState(true);
  const baseId = useId();
  const triggerId = `${baseId}-trigger`;
  const contentId = `${baseId}-content`;

  const plan = run.plan ?? [];
  const statuses = planStatuses(run);
  const done = statuses.filter((s) => s === 'done').length;
  const allDone = plan.length > 0 && done === plan.length;
  const revisions = run.steps.filter(
    (s) => s.type === 'reasoning' && s.output?.message === 'Rencana diperbarui',
  );
  const latest = revisions.at(-1);

  return (
    <section aria-labelledby={triggerId} className="rounded-2xl border border-border">
      <h2 className="text-lg font-semibold text-ink-900">
        <button
          id={triggerId}
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((o) => !o)}
          className="group flex min-h-11 w-full items-center gap-2.5 rounded-2xl px-3.5 py-2 text-left hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ClipboardList
            size={18}
            aria-hidden
            className={allDone ? 'text-success-600' : 'text-ink-500'}
          />
          <span className="min-w-0 flex-1">Langkah kerja</span>
          {plan.length > 0 && (
            <span
              className={`shrink-0 text-sm font-semibold tabular-nums ${
                allDone ? 'text-success-600' : 'text-ink-500'
              }`}
            >
              <span className="sr-only">
                {done} dari {plan.length} langkah selesai
              </span>
              <span aria-hidden>
                {done}/{plan.length}
              </span>
            </span>
          )}
          <ChevronRight
            size={14}
            aria-hidden
            className={`shrink-0 text-ink-500 transition-transform duration-150 ${
              open ? 'rotate-90' : ''
            }`}
          />
        </button>
      </h2>

      <div id={contentId} role="region" aria-labelledby={triggerId} hidden={!open}>
        <div className="px-2 pb-2">
          {latest && (
            <div className="animate-enter mx-1.5 mb-2 rounded-xl bg-accent-500/10 px-3 py-2 text-sm text-ink-900">
              <p className="mb-0.5 inline-flex items-center gap-1 font-semibold text-accent-700">
                <RefreshCw size={12} aria-hidden /> Rencana diperbarui
              </p>
              <p>
                <span className="font-semibold">Alasan: </span>
                {String(latest.output?.reason ?? '')}
              </p>
            </div>
          )}

          {plan.length === 0 ? (
            <p className="flex items-center gap-2.5 px-1.5 py-2 text-sm text-ink-500">
              <StatusMark status="running" /> Agent sedang menyusun rencana…
            </p>
          ) : (
            <ol aria-live="polite">
              {plan.map((step, i) => {
                const st = statuses[i];
                return (
                  <li
                    key={`${step.step}-${step.goal}`}
                    className={`animate-enter flex min-h-9 items-start gap-2.5 rounded-xl px-1.5 py-1.5 ${
                      st === 'approval' ? 'bg-accent-500/10' : ''
                    }`}
                  >
                    <span className="mt-px">
                      <StatusMark status={st} />
                    </span>
                    <span className="sr-only">{LABEL[st]}: </span>
                    <div className="min-w-0 flex-1 text-sm leading-5">
                      <p className={`transition-colors duration-200 ${TEXT[st]}`}>
                        <span className="tabular-nums">{step.step}.</span> {step.goal}
                      </p>
                      {step.tool && (
                        <p className="mt-0.5 text-xs text-ink-500">
                          {TOOL_LABEL[step.tool] ?? step.tool}{' '}
                          <code className="font-mono">{step.tool}</code>
                        </p>
                      )}
                    </div>
                    {(st === 'approval' || st === 'error') && (
                      <span className={`shrink-0 pt-0.5 text-xs font-semibold ${TONE[st]}`}>
                        {LABEL[st]}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
