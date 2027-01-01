import { Bot, History, Lock, Send } from '../components/icons';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { ComposerLoader } from '@/components/application/composer-loader/composer-loader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/segmented-tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '../auth/useAuth';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Notice } from '../components/ui/Notice';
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

// ComposerLoader menghitung gradasi dari hex, jadi tidak bisa memakai token OKLCH.
const LOADER_COLORS: [string, string, string, string] = [
  '#2f6a45',
  '#5d9670',
  '#c08a4a',
  '#2f6a45',
];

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
  const quota = useApi<{
    data: { limit: number; remaining: number; mode: 'gemini' | 'simulasi' | 'offline' };
  }>('/api/agent/quota');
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

  // Layanan gratis tertidur bila lama tidak dipakai: cek ulang sampai bangun
  const offline = quota.data?.data.mode === 'offline';
  useEffect(() => {
    if (!offline) return;
    const t = setInterval(reloadQuota, 15_000);
    return () => clearInterval(t);
  }, [offline, reloadQuota]);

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
            Tulis kebutuhan besok dengan kalimat biasa. <Term>Agent</Term> menyusun rencana produksi
            dari data usaha, lalu Anda yang memutuskan.
          </>
        }
      />

      {quota.data?.data.mode === 'simulasi' && (
        <div className="mb-4">
          <Notice tone="warning">
            <strong>Mode simulasi, bukan AI.</strong> Langkahnya tetap dan hanya mengenali kalimat
            sederhana seperti “maksimal 150” atau “jangan buat bukhari”. Isi API key Gemini untuk
            memakai <Term>agent</Term> sungguhan.
          </Notice>
        </div>
      )}
      {offline && (
        <div className="mb-4">
          <Notice tone="warning">
            Layanan <Term>agent</Term> belum aktif. Bila baru dibuka, tunggu sekitar satu menit.
            Sementara itu rencana bisa diisi sendiri di menu Produksi.
          </Notice>
        </div>
      )}

      {/* Cahaya mengitari kotak instruksi selama agent bekerja (BoardUI). */}
      <ComposerLoader
        active={submitting || busy}
        radius={16}
        colors={LOADER_COLORS}
        className="mb-6"
      >
        <div className="rounded-2xl border border-border p-5">
          <form onSubmit={submit}>
            <label
              htmlFor="instruction"
              className="mb-2 flex items-center gap-2 font-semibold text-ink-900"
            >
              <Bot size={18} className="text-primary-600" aria-hidden />{' '}
              <span>
                Instruksi untuk <Term>agent</Term>
              </span>
            </label>
            <Textarea
              ref={inputRef}
              id="instruction"
              rows={2}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void submit();
              }}
              placeholder="Contoh: besok ada tambahan 20 box isi 3 arem, dan tuna cukup 15 saja"
              maxLength={500}
              disabled={!isOwner}
            />
            <div className="mt-3 flex flex-col gap-4">
              <div className="flex flex-wrap gap-2" aria-label="Contoh instruksi">
                {SUGGESTED_INSTRUCTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!isOwner}
                    onClick={() => {
                      setInstruction(s);
                      inputRef.current?.focus();
                    }}
                    className="inline-flex min-h-9 items-center rounded-full bg-well px-3 text-left text-sm text-ink-700 transition-colors duration-[120ms] hover:bg-primary-100 hover:text-primary-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus active:bg-primary-100 disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {s}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                {!isOwner ? (
                  <p className="flex items-center gap-1.5 text-sm text-ink-500">
                    <Lock size={14} aria-hidden /> Hanya pemilik usaha yang dapat memberi instruksi.
                  </p>
                ) : busy ? (
                  <p className="text-sm text-ink-500">
                    Tunggu sampai instruksi sebelumnya selesai.
                  </p>
                ) : (
                  <p className="text-sm text-ink-500">
                    <kbd className="rounded-md border border-border bg-canvas px-1.5 py-0.5 font-sans text-xs text-ink-700">
                      Ctrl
                    </kbd>{' '}
                    +{' '}
                    <kbd className="rounded-md border border-border bg-canvas px-1.5 py-0.5 font-sans text-xs text-ink-700">
                      Enter
                    </kbd>{' '}
                    untuk mengirim
                    {quota.data && (
                      <span
                        className={`block ${
                          quota.data.data.remaining <= 2 ? 'font-semibold text-danger-600' : ''
                        }`}
                      >
                        Sisa {quota.data.data.remaining} dari {quota.data.data.limit} instruksi jam
                        ini
                      </span>
                    )}
                  </p>
                )}
                <Button
                  type="submit"
                  icon={<Send size={16} aria-hidden />}
                  loading={submitting}
                  disabled={!isOwner || busy || instruction.trim().length < 5}
                >
                  <span>
                    Jalankan <Term>agent</Term>
                  </span>
                </Button>
              </div>
            </div>
          </form>
        </div>
      </ComposerLoader>

      {history.error && (
        <div className="mb-6">
          <ErrorBanner message={history.error} onRetry={history.reload} />
        </div>
      )}
      {detail.error && (
        <div className="mb-6">
          <ErrorBanner message={detail.error} onRetry={detail.reload} />
        </div>
      )}

      {!runId && history.data && <HowItWorks />}
      {!history.data && !history.error && (
        <div
          className="grid gap-6 xl:grid-cols-12"
          aria-busy="true"
          aria-label="Memuat riwayat agent"
        >
          <Skeleton className="h-64 w-full rounded-2xl xl:col-span-7" />
          <Skeleton className="h-64 w-full rounded-2xl xl:col-span-5" />
        </div>
      )}

      {runId && (
        <div className="grid gap-6 xl:grid-cols-12">
          {/* Kiri: instruksi yang sedang dikerjakan, kemajuan, temuan, aksi */}
          <div className="flex min-w-0 flex-col gap-6 xl:col-span-7">
            {!run && !detail.error && <Skeleton className="h-40 w-full" />}
            {run && (
              <>
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-ink-500">
                      <time dateTime={run.created_at}>{formatDateTime(run.created_at)}</time>
                    </p>
                    <h2 className="mt-1 text-xl font-bold text-ink-900">“{run.instruction}”</h2>
                  </div>
                  <Badge tone={RUN_STATUS[run.status].tone}>{RUN_STATUS[run.status].text}</Badge>
                </header>
                <RunProgress run={run} />
                {/* Saat menunggu keputusan, alasan agent sudah ada di kartu persetujuan */}
                {run.status !== 'awaiting_approval' && <RunSummary run={run} />}
                {run.pending_actions.length > 0 && (
                  <section aria-labelledby="actions-title" className="flex flex-col gap-4">
                    <h2 id="actions-title" className="text-lg font-semibold text-ink-900">
                      Aksi yang diajukan
                    </h2>
                    {run.pending_actions.map((a) => (
                      <ApprovalCard key={a.id} action={a} onDecided={detail.reload} />
                    ))}
                  </section>
                )}
              </>
            )}
          </div>

          {/* Kanan: rencana dan riwayat langkah (di ponsel tampil setelah hasil) */}
          <div className="min-w-0 xl:col-span-5">
            <Card className="p-5 xl:sticky xl:top-6">
              {run ? (
                <Tabs defaultValue="plan" className="gap-4">
                  <TabsList className="w-full group-data-[orientation=horizontal]/tabs:h-12">
                    <TabsTrigger value="plan" className="min-h-10">
                      Langkah kerja
                    </TabsTrigger>
                    <TabsTrigger value="log" className="min-h-10">
                      Catatan alat
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="plan">
                    <PlanPanel run={run} />
                  </TabsContent>
                  <TabsContent value="log">
                    <ToolLog run={run} />
                  </TabsContent>
                </Tabs>
              ) : (
                <Skeleton className="h-40 w-full" />
              )}
            </Card>
          </div>
        </div>
      )}

      {history.data && history.data.data.length > 0 && (
        <section aria-labelledby="history-title" className="mt-8">
          <h2
            id="history-title"
            className="mb-3 flex items-center gap-2 text-lg font-semibold text-ink-900"
          >
            <History size={18} className="text-ink-500" aria-hidden /> Riwayat instruksi
          </h2>
          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className="w-full px-4 text-ink-500">
                    Instruksi
                  </TableHead>
                  <TableHead scope="col" className="hidden px-4 text-ink-500 sm:table-cell">
                    Waktu
                  </TableHead>
                  <TableHead scope="col" className="px-4 text-right text-ink-500">
                    Status
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.data.data.map((r) => (
                  <TableRow
                    key={r.id}
                    className={r.id === runId ? 'bg-primary-50 hover:bg-primary-50' : ''}
                  >
                    <TableCell className="w-full max-w-0 px-4 py-1">
                      <button
                        type="button"
                        onClick={() => setParams({ run: r.id })}
                        aria-current={r.id === runId ? 'true' : undefined}
                        className="flex min-h-11 w-full flex-col justify-center text-left"
                      >
                        <span className="block truncate text-ink-900">{r.instruction}</span>
                        <span className="text-xs text-ink-500 sm:hidden">
                          {formatDateTime(r.created_at)}
                        </span>
                      </button>
                    </TableCell>
                    <TableCell className="hidden px-4 py-1 whitespace-nowrap text-ink-500 tabular-nums sm:table-cell">
                      {formatDateTime(r.created_at)}
                    </TableCell>
                    <TableCell className="px-4 py-1 text-right whitespace-nowrap">
                      <Badge tone={RUN_STATUS[r.status].tone}>{RUN_STATUS[r.status].text}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}
    </>
  );
}
