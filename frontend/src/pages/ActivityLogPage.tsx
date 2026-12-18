import { History, Construction } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { Term } from '../components/ui/Term';

// Placeholder — isi halaman dibangun pada fase F9.
export default function ActivityLogPage() {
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
            Jejak semua aksi <Term>agent</Term> dan keputusan pengguna.
          </>
        }
      />
      <EmptyState
        icon={Construction}
        title="Halaman sedang disiapkan"
        description={
          <>
            <History size={14} className="inline" aria-hidden /> Fitur ini dibangun pada fase F9.
          </>
        }
      />
    </>
  );
}
