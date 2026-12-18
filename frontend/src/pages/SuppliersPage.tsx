import { Truck, Construction } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { Term } from '../components/ui/Term';

// Placeholder — isi halaman dibangun pada fase F4.
export default function SuppliersPage() {
  return (
    <>
      <PageHeader
        title={
          <>
            <Term>Supplier</Term> & PO
          </>
        }
        description={
          <>
            Daftar <Term>supplier</Term> dan <Term>purchase order</Term>.
          </>
        }
      />
      <EmptyState
        icon={Construction}
        title="Halaman sedang disiapkan"
        description={
          <>
            <Truck size={14} className="inline" aria-hidden /> Fitur ini dibangun pada fase F4.
          </>
        }
      />
    </>
  );
}
