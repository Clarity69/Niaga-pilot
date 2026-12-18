import { Users, Construction } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';

// Placeholder — isi halaman dibangun pada fase F4–F5.
export default function CustomersPage() {
  return (
    <>
      <PageHeader title={<>Pelanggan</>} description={<>Data pelanggan dan peta sebarannya.</>} />
      <EmptyState
        icon={Construction}
        title="Halaman sedang disiapkan"
        description={
          <>
            <Users size={14} className="inline" aria-hidden /> Fitur ini dibangun pada fase F4–F5.
          </>
        }
      />
    </>
  );
}
