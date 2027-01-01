import { useState } from 'react';
import { ClipboardList } from '../components/icons';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { TabBar } from '../components/ui/TabBar';
import { HistoryTab } from '../features/production/HistoryTab';
import { useApi } from '../hooks/useApi';
import { useRefresh } from '../hooks/useRefresh';
import type { ProductionToday } from '../lib/types';
import { NextTab } from '../features/production/NextTab';
import { TodayTab } from '../features/production/TodayTab';

type Tab = 'today' | 'next' | 'history';
export default function ProductionPage() {
  const [tab, setTab] = useState<Tab>('today');
  const { data, error, reload } = useApi<{ data: ProductionToday }>('/api/production/today');
  useRefresh(reload);
  const day = data?.data;

  return (
    <>
      <PageHeader
        title="Produksi & Sisa"
        description="Catat jumlah jadi setiap pagi, lalu hitung sisanya saat tutup. Dari sini saran untuk besok dihitung."
      />
      <TabBar<Tab>
        label="Bagian produksi"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'today', label: 'Hari ini' },
          { key: 'next', label: 'Rencana berikutnya' },
          { key: 'history', label: 'Riwayat' },
        ]}
      />
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={reload} />
        </div>
      )}
      {tab === 'history' ? (
        <HistoryTab />
      ) : !day ? (
        !error && <Skeleton className="h-96 w-full" />
      ) : day.products.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Belum ada produk buatan sendiri"
          description='Tandai produk sebagai "Dibuat sendiri setiap hari" di menu Produk & Stok.'
        />
      ) : tab === 'today' ? (
        <TodayTab day={day} reload={reload} />
      ) : (
        <NextTab next={day.next} closedToday={day.closed_today} reload={reload} />
      )}
    </>
  );
}
