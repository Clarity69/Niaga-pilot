import { ShoppingCart, Construction } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';

// Placeholder — isi halaman dibangun pada fase F4.
export default function SalesPage() {
  return (
    <>
      <PageHeader
        title={<>Penjualan</>}
        description={<>Catat dan telusuri transaksi penjualan.</>}
      />
      <EmptyState
        icon={Construction}
        title="Halaman sedang disiapkan"
        description={
          <>
            <ShoppingCart size={14} className="inline" aria-hidden /> Fitur ini dibangun pada fase
            F4.
          </>
        }
      />
    </>
  );
}
