import { Bot, History, User } from '../components/icons';
import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { Term } from '../components/ui/Term';
import { useToast } from '../components/ui/toast-context';
import { ACTION_LABEL, describe } from '../features/activity/activityMeta';
import { useApi } from '../hooks/useApi';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { ActivityEntry } from '../lib/types';

type Actor = 'all' | 'agent' | 'user';
type Page = { data: ActivityEntry[]; next_before: string | null };

/** Log Aktivitas: jejak audit semua aksi agent dan pengguna, terbaru di atas. */
export default function ActivityLogPage() {
  const toast = useToast();
  const [actor, setActor] = useState<Actor>('all');
  const first = useApi<Page>(`/api/activity?actor=${actor}`);
  // Halaman berikutnya ("Muat lebih banyak") disimpan per filter
  const [more, setMore] = useState<{
    actor: Actor;
    rows: ActivityEntry[];
    next: string | null;
  } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const extra = more?.actor === actor ? more : null;
  const rows = [...(first.data?.data ?? []), ...(extra?.rows ?? [])];
  const next = extra ? extra.next : (first.data?.next_before ?? null);

  async function loadMore() {
    if (!next) return;
    setLoadingMore(true);
    try {
      const page = await api<Page>(
        `/api/activity?actor=${actor}&before=${encodeURIComponent(next)}`,
      );
      setMore({ actor, rows: [...(extra?.rows ?? []), ...page.data], next: page.next_before });
    } catch (e) {
      toast.show((e as Error).message, 'error');
    } finally {
      setLoadingMore(false);
    }
  }

  const tabs: { key: Actor; label: string }[] = [
    { key: 'all', label: 'Semua' },
    { key: 'agent', label: 'Agent' },
    { key: 'user', label: 'Pengguna' },
  ];

  return (
    <>
      <PageHeader
        title={
          <>
            <Term>Log</Term> Aktivitas
          </>
        }
        description={
          <>
            Jejak semua aksi <Term>agent</Term> dan keputusan pengguna. Setiap perubahan data dan
            persetujuan tercatat di sini.
          </>
        }
      />

      <div
        role="tablist"
        aria-label="Filter pelaku"
        className="mb-6 inline-flex rounded-xl border border-border bg-surface p-1"
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={actor === t.key}
            onClick={() => setActor(t.key)}
            className={`min-h-10 rounded-lg px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 ${
              actor === t.key ? 'bg-primary-600 text-on-primary' : 'text-ink-500 hover:text-ink-900'
            }`}
          >
            {t.key === 'agent' ? <Term>{t.label}</Term> : t.label}
          </button>
        ))}
      </div>

      {first.error && <ErrorBanner message={first.error} onRetry={first.reload} />}
      {first.loading && !first.data && <Skeleton className="h-72 w-full" />}
      {first.data && rows.length === 0 && (
        <EmptyState
          icon={History}
          title="Belum ada aktivitas"
          description="Aktivitas akan tercatat saat data diubah atau agent bekerja."
        />
      )}
      {rows.length > 0 && (
        <Card className={`p-0 ${first.loading ? 'opacity-70' : ''}`}>
          <ol className="divide-y divide-border">
            {rows.map((r) => {
              const agent = r.actor_type === 'agent';
              const runId = agent
                ? r.actor_id
                : r.action === 'agent.run_started'
                  ? (r.detail?.run_id as string | undefined)
                  : null;
              const text = describe(r.action, r.detail);
              return (
                <li key={r.id} className="flex gap-3 px-5 py-4">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      agent ? 'bg-primary-50 text-primary-600' : 'bg-canvas text-ink-500'
                    }`}
                    aria-hidden
                  >
                    {agent ? <Bot size={18} /> : <User size={18} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="font-semibold text-ink-900">
                        {agent ? <Term>Agent</Term> : r.actor_name}
                      </span>
                      {r.actor_role && (
                        <Badge tone="neutral">
                          {r.actor_role === 'owner' ? 'Pemilik' : 'Staf'}
                        </Badge>
                      )}
                      <span className="text-ink-900">{ACTION_LABEL[r.action] ?? r.action}</span>
                    </p>
                    {text && <p className="mt-0.5 break-words text-sm text-ink-500">{text}</p>}
                    <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-ink-500">
                      <time dateTime={r.created_at}>{formatDateTime(r.created_at)}</time>
                      {runId && (
                        <Link
                          to={`/agent?run=${runId}`}
                          className="text-primary-600 hover:underline"
                        >
                          {agent && r.run_instruction
                            ? `Run: “${r.run_instruction}”`
                            : 'Lihat run agent'}
                        </Link>
                      )}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
          {next && (
            <div className="border-t border-border p-4 text-center">
              <Button variant="outline" loading={loadingMore} onClick={() => void loadMore()}>
                Muat lebih banyak
              </Button>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
