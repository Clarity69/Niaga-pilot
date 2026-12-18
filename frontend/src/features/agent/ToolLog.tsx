import {
  CheckCircle2,
  ChevronRight,
  Hand,
  Loader2,
  MessageSquareText,
  TriangleAlert,
  UserCheck,
  UserX,
} from 'lucide-react';
import type { AgentRunDetail, AgentStep } from '../../lib/types';
import { briefInput, briefOutput, TOOL_LABEL } from './toolMeta';

type Entry =
  { kind: 'tool'; call: AgentStep; result: AgentStep | null } | { kind: 'note'; step: AgentStep };

/** Pasangkan tool_call dengan tool_result berikutnya untuk tool yang sama. */
function entries(steps: AgentStep[]): Entry[] {
  const out: Entry[] = [];
  const used = new Set<string>();
  for (const s of steps) {
    if (s.type === 'tool_call') {
      const result =
        steps.find(
          (r) =>
            r.type === 'tool_result' &&
            r.idx > s.idx &&
            r.tool_name === s.tool_name &&
            !used.has(r.id),
        ) ?? null;
      if (result) used.add(result.id);
      out.push({ kind: 'tool', call: s, result });
    } else if (s.type === 'reasoning' || s.type === 'approval_request') {
      if (s.output?.message === 'Rencana diperbarui') continue; // tampil di panel Rencana
      out.push({ kind: 'note', step: s });
    }
  }
  return out;
}

function Json({ value }: { value: unknown }) {
  return (
    <pre className="max-h-56 overflow-auto rounded-lg bg-canvas p-2 font-mono text-xs leading-relaxed text-ink-900">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function ToolItem({ call, result }: { call: AgentStep; result: AgentStep | null }) {
  const running = !result;
  const ok = result?.status === 'ok';
  const tool = call.tool_name ?? '';
  const Icon = running ? Loader2 : ok ? CheckCircle2 : TriangleAlert;
  return (
    <li className="animate-enter">
      <details className="group rounded-xl border border-border bg-surface">
        <summary className="flex min-h-11 cursor-pointer list-none items-start gap-2 px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 [&::-webkit-details-marker]:hidden">
          <Icon
            size={16}
            className={`mt-0.5 shrink-0 ${running ? 'animate-spin text-info-600' : ok ? 'text-success-600' : 'text-danger-600'}`}
            aria-label={running ? 'berjalan' : ok ? 'berhasil' : 'gagal'}
          />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-semibold text-ink-900">{TOOL_LABEL[tool] ?? tool}</span>
              <code className="font-mono text-xs text-ink-500">{tool}</code>
              {result?.duration_ms != null && (
                <span className="ml-auto text-xs tabular-nums text-ink-500">
                  {(result.duration_ms / 1000).toLocaleString('id-ID', {
                    maximumFractionDigits: 1,
                  })}{' '}
                  dtk
                </span>
              )}
            </p>
            <p className="truncate text-xs text-ink-500">{briefInput(call.input)}</p>
            {result && (
              <p className={`text-xs ${ok ? 'text-ink-900' : 'text-danger-600'}`}>
                {briefOutput(tool, result.output)}
              </p>
            )}
          </div>
          <ChevronRight
            size={16}
            className="mt-0.5 shrink-0 text-ink-500 transition-transform group-open:rotate-90"
            aria-hidden
          />
        </summary>
        <div className="space-y-2 border-t border-border px-3 py-2">
          <p className="text-xs font-semibold text-ink-500">Input</p>
          <Json value={call.input ?? {}} />
          {result && (
            <>
              <p className="text-xs font-semibold text-ink-500">Output</p>
              <Json value={result.output} />
            </>
          )}
        </div>
      </details>
    </li>
  );
}

function Note({ step }: { step: AgentStep }) {
  const msg = String(step.output?.message ?? '');
  if (step.type === 'approval_request') {
    return (
      <li className="animate-enter flex items-start gap-2 rounded-xl bg-accent-500/10 px-3 py-2 text-sm text-ink-900">
        <Hand size={16} className="mt-0.5 shrink-0 text-accent-700" aria-hidden />
        Agent berhenti dan menunggu persetujuan pemilik.
      </li>
    );
  }
  const Icon =
    step.status === 'approved'
      ? UserCheck
      : step.status === 'rejected' || step.status === 'failed'
        ? UserX
        : MessageSquareText;
  return (
    <li className="animate-enter flex items-start gap-2 px-1 text-sm text-ink-900">
      <Icon size={16} className="mt-0.5 shrink-0 text-ink-500" aria-hidden />
      <span className="whitespace-pre-line">{msg}</span>
    </li>
  );
}

export function ToolLog({ run }: { run: AgentRunDetail }) {
  const items = entries(run.steps);
  return (
    <section aria-labelledby="log-title">
      <h2 id="log-title" className="mb-3 font-semibold text-ink-900">
        Log <em>tool</em>
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-ink-500">Belum ada tool yang dipanggil.</p>
      ) : (
        <ol className="space-y-2" aria-live="polite">
          {items.map((e) =>
            e.kind === 'tool' ? (
              <ToolItem key={e.call.id} call={e.call} result={e.result} />
            ) : (
              <Note key={e.step.id} step={e.step} />
            ),
          )}
        </ol>
      )}
    </section>
  );
}
