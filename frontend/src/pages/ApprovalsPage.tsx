import { CheckCheck, Hand } from '../components/icons';
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { TabBar } from '../components/ui/TabBar';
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

      <TabBar label="Status persetujuan" value={tab} onChange={setTab} tabs={tabs} />

      {list.error && <ErrorBanner message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && (
        <div className="flex max-w-3xl flex-col gap-4">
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
              ? 'Saat agent mengajukan rencana produksi, kartunya muncul di sini dan jumlahnya bisa Anda koreksi.'
              : 'Riwayat persetujuan dan penolakan akan tampil di sini.'
          }
        />
      )}
      {list.data && list.data.data.length > 0 && (
        <div
          className={`flex max-w-3xl flex-col gap-4 transition-opacity duration-[120ms] ${list.loading ? 'opacity-70' : ''}`}
        >
          {list.data.data.map((a) => (
            <ApprovalCard key={a.id} action={a} onDecided={list.reload} showInstruction />
          ))}
        </div>
      )}
    </>
  );
}
