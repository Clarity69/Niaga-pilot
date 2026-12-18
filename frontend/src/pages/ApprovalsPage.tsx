import { Hand, Construction } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { Term } from '../components/ui/Term';

// Placeholder — isi halaman dibangun pada fase F8.
export default function ApprovalsPage() {
  return (
    <>
      <PageHeader
        title={<>Persetujuan</>}
        description={
          <>
            Aksi penting dari <Term>agent</Term> yang menunggu keputusan Anda.
          </>
        }
      />
      <EmptyState
        icon={Construction}
        title="Halaman sedang disiapkan"
        description={
          <>
            <Hand size={14} className="inline" aria-hidden /> Fitur ini dibangun pada fase F8.
          </>
        }
      />
    </>
  );
}
