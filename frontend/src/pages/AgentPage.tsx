import { Bot, History, Lock, Send, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Textarea } from '../components/ui/Field';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { Term } from '../components/ui/Term';
import { useToast } from '../components/ui/toast-context';
import { HowItWorks } from '../features/agent/HowItWorks';
import { PlanPanel } from '../features/agent/PlanPanel';
import { RunProgress } from '../features/agent/RunProgress';
import { RunSummary } from '../features/agent/RunSummary';
import { isActive, RUN_STATUS } from '../features/agent/runStatus';
import { ToolLog } from '../features/agent/ToolLog';
import { ApprovalCard } from '../features/approvals/ApprovalCard';
import { useApi } from '../hooks/useApi';
import { useRealtime } from '../hooks/useRealtime';
import { SUGGESTED_INSTRUCTIONS } from '../lib/agentSuggestions';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { AgentRunDetail, AgentRunListItem } from '../lib/types';

/**
 * Agent Workspace (DESIGN.md §5): kiri = instruksi, ringkasan & kartu persetujuan;
 * kanan = rencana + log tool. Diperbarui real-time lewat Supabase Realtime,
 * dengan polling cadangan selama run aktif (bila koneksi realtime terputus).
 */
export default function AgentPage() {
  const { isOwner } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [instruction, setInstruction] = useState(params.get('instruksi') ?? '');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const history = useApi<{ data: AgentRunListItem[] }>('/api/agent/runs?limit=15');
  const quota = useApi<{ data: { limit: number; remaining: number } }>('/api/agent/quota');
  const { reload: reloadQuota } = quota;
  const runId = params.get('run') ?? history.data?.data[0]?.id ?? null;
  const detail = useApi<{ data: AgentRunDetail }>(runId ? `/api/agent/runs/${runId}` : null);
  const run = detail.data?.data && detail.data.data.id === runId ? detail.data.data : null;

  useRealtime(
    runId && `run-${runId}`,
    [
      { table: 'agent_steps', filter: `run_id=eq.${runId}` },
      { table: 'agent_runs', filter: `id=eq.${runId}` },
      { table: 'pending_actions', filter: `run_id=eq.${runId}` },
    ],
    () => {
      detail.reload();
      history.reload();
    },
  );

  // Polling cadangan selama agent bekerja
  const active = run ? isActive(run.status) : false;
  const { reload: reloadDetail } = detail;
  const { reload: reloadHistory } = history;
  useEffect(() => {
    if (!active) return;
    const t = setInterval(reloadDetail, 4000);
    return () => clearInterval(t);
  }, [active, reloadDetail]);
  // Saat run berubah dari aktif ke selesai, segarkan riwayat
  useEffect(() => {
    if (!active) reloadHistory();
  }, [active, reloadHistory]);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    const text = instruction.trim();
    if (text.length < 5) return;
    setSubmitting(true);
    try {
      const { run_id } = await api<{ run_id: string }>('/api/agent/runs', {
        method: 'POST',
        body: JSON.stringify({ instruction: text }),
      });
      setInstruction('');
      setParams({ run: run_id });
      history.reload();
      reloadQuota();
    } catch (err) {
      toast.show((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const busy = history.data?.data.some((r) => isActive(r.status)) ?? false;

  return (
    <>
      <PageHeader
        title={<Term>Agent</Term>}
        description={
          <>
            Beri instruksi tingkat tinggi. <Term>Agent</Term> menyusun rencana, memakai data usaha,
            lalu meminta persetujuan Anda sebelum aksi penting.
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-5">
        {/* Kiri 60%: instruksi, ringkasan, persetujuan */}
        <div className={`flex flex-col gap-6 ${runId ? 'xl:col-span-3' : 'xl:col-span-5'}`}>
          <Card className="p-5">
            <form onSubmit={submit}>
              <label
                htmlFor="instruction"
                className="mb-2 flex items-center gap-2 font-semibold text-ink-900"
              >
                <Bot size={18} className="text-primary-600" aria-hidden /> Instruksi untuk{' '}
                <Term>agent</Term>
              </label>
              <Textarea
                ref={inputRef}
                id="instruction"
                rows={3}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void submit();
                }}
                placeholder="Contoh: Kenapa penjualan minggu ini turun, dan apa yang harus aku lakukan?"
                maxLength={500}
                disabled={!isOwner}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {SUGGESTED_INSTRUCTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!isOwner}
                    onClick={() => {
                      setInstruction(s);
                      inputRef.current?.focus();
                    }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-left text-xs text-ink-900 hover:border-primary-600 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Sparkles size={12} className="text-accent-500" aria-hidden /> {s}
                  </button>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
                {!isOwner ? (
                  <p className="flex items-center gap-1 text-xs text-ink-500">
                    <Lock size={12} aria-hidden /> Hanya pemilik usaha yang dapat memberi instruksi.
                  </p>
                ) : busy ? (
                  <p className="text-xs text-ink-500">
                    Tunggu sampai instruksi sebelumnya selesai.
                  </p>
                ) : (
                  <p className="text-xs text-ink-500">
                    Ctrl + Enter untuk mengirim
                    {quota.data && (
                      <>
                        {' · '}
                        <span
                          className={
                            quota.data.data.remaining <= 2 ? 'font-semibold text-danger-600' : ''
                          }
                        >
                          sisa {quota.data.data.remaining} dari {quota.data.data.limit} instruksi
                          jam ini
                        </span>
                      </>
                    )}
                  </p>
                )}
                <Button
                  type="submit"
                  icon={<Send size={16} aria-hidden />}
                  loading={submitting}
                  disabled={!isOwner || busy || instruction.trim().length < 5}
                >
                  Jalankan <Term>agent</Term>
                </Button>
              </div>
            </form>
          </Card>

          {history.error && <ErrorBanner message={history.error} onRetry={history.reload} />}
          {detail.error && <ErrorBanner message={detail.error} onRetry={detail.reload} />}

          {!runId && history.data && <HowItWorks />}

          {runId && !run && !detail.error && <Skeleton className="h-40 w-full" />}

          {run && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-ink-500">{formatDateTime(run.created_at)}</p>
                  <p className="text-lg font-semibold text-ink-900">“{run.instruction}”</p>
                </div>
                <Badge tone={RUN_STATUS[run.status].tone}>{RUN_STATUS[run.status].text}</Badge>
              </div>
              <RunProgress run={run} />
              <RunSummary run={run} />
              {run.pending_actions.length > 0 && (
                <section aria-labelledby="actions-title" className="flex flex-col gap-4">
                  <h2 id="actions-title" className="font-semibold text-ink-900">
                    Aksi yang diajukan <Term>agent</Term>
                  </h2>
                  {run.pending_actions.map((a) => (
                    <ApprovalCard key={a.id} action={a} onDecided={detail.reload} />
                  ))}
                </section>
              )}
            </>
          )}
        </div>

        {/* Kanan 40%: timeline eksekusi (di ponsel tampil setelah hasil, sebelum riwayat) */}
        {runId && (
          <div className="xl:col-span-2">
            <Card className="flex flex-col gap-6 p-5 xl:sticky xl:top-6">
              {run ? (
                <>
                  <PlanPanel run={run} />
                  <ToolLog run={run} />
                </>
              ) : (
                <Skeleton className="h-40 w-full" />
              )}
            </Card>
          </div>
        )}
      </div>

      {history.data && history.data.data.length > 0 && (
        <Card className="mt-6 p-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold text-ink-900">
            <History size={18} aria-hidden /> Riwayat instruksi
          </h2>
          <ul className="divide-y divide-border">
            {history.data.data.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setParams({ run: r.id })}
                  aria-current={r.id === runId ? 'true' : undefined}
                  className={`flex min-h-11 w-full items-center gap-3 px-2 py-2 text-left text-sm hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 ${
                    r.id === runId ? 'bg-primary-50' : ''
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ink-900">{r.instruction}</span>
                    <span className="text-xs text-ink-500">{formatDateTime(r.created_at)}</span>
                  </span>
                  <Badge tone={RUN_STATUS[r.status].tone}>{RUN_STATUS[r.status].text}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
