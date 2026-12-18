import { FileText, Construction } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { Term } from '../components/ui/Term';

// Placeholder — isi halaman dibangun pada fase F9.
export default function ReportsPage() {
  return (
    <>
      <PageHeader
        title={<>Laporan</>}
        description={
          <>
            Laporan yang dibuat oleh <Term>agent</Term>.
          </>
        }
      />
      <EmptyState
        icon={Construction}
        title="Halaman sedang disiapkan"
        description={
          <>
            <FileText size={14} className="inline" aria-hidden /> Fitur ini dibangun pada fase F9.
          </>
        }
      />
    </>
  );
}
