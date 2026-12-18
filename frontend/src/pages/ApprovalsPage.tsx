import { CheckCheck, Hand } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { Term } from '../components/ui/Term';
import { ApprovalCard } from '../features/approvals/ApprovalCard';
import { usePending } from '../features/approvals/pending-context';
import { useApi } from '../hooks/useApi';
import type { PendingAction } from '../lib/types';

type Tab = 'pending' | 'history';

/** Pusat Persetujuan: tab Menunggu / Riwayat, diperbarui real-time. */
export default function ApprovalsPage() {
  const { isOwner } = useAuth();
  const { count, version } = usePending();
  const [tab, setTab] = useState<Tab>('pending');
  const list = useApi<{ data: PendingAction[] }>(`/api/approvals?status=${tab}`);
  const { reload } = list;

  // Muat ulang saat ada perubahan pending_actions (Realtime via PendingProvider)
  useEffect(() => {
    if (version > 0) reload();
  }, [version, reload]);

  const tabs: { key: Tab; label: string }[] = [
    { key: 'pending', label: `Menunggu${count ? ` (${count})` : ''}` },
    { key: 'history', label: 'Riwayat' },
  ];

  return (
    <>
      <PageHeader
        title="Persetujuan"
        description={
          <>
            Aksi penting yang diajukan <Term>agent</Term> tidak dijalankan sebelum disetujui pemilik
            usaha.
            {!isOwner && ' Anda dapat melihat, tetapi hanya pemilik yang dapat memutuskan.'}
          </>
        }
      />

      <div
        role="tablist"
        aria-label="Status persetujuan"
        className="mb-6 inline-flex rounded-xl border border-border bg-surface p-1"
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`min-h-10 rounded-lg px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 ${
              tab === t.key ? 'bg-primary-600 text-white' : 'text-ink-500 hover:text-ink-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {list.error && <ErrorBanner message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}
      {list.data && list.data.data.length === 0 && (
        <EmptyState
          icon={tab === 'pending' ? CheckCheck : Hand}
          title={tab === 'pending' ? 'Tidak ada yang menunggu persetujuan' : 'Belum ada keputusan'}
          description={
            tab === 'pending'
              ? 'Saat agent mengajukan aksi penting (mis. mengirim PO), kartunya akan muncul di sini.'
              : 'Riwayat persetujuan dan penolakan akan tampil di sini.'
          }
        />
      )}
      {list.data && list.data.data.length > 0 && (
        <div className={`grid gap-4 lg:grid-cols-2 ${list.loading ? 'opacity-70' : ''}`}>
          {list.data.data.map((a) => (
            <ApprovalCard key={a.id} action={a} onDecided={list.reload} showInstruction />
          ))}
        </div>
      )}
    </>
  );
}
