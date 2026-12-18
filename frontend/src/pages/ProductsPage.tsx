import { Package, Construction } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';

// Placeholder — isi halaman dibangun pada fase F4.
export default function ProductsPage() {
  return (
    <>
      <PageHeader
        title={<>Produk & Stok</>}
        description={<>Kelola produk, stok, dan riwayat mutasi.</>}
      />
      <EmptyState
        icon={Construction}
        title="Halaman sedang disiapkan"
        description={
          <>
            <Package size={14} className="inline" aria-hidden /> Fitur ini dibangun pada fase F4.
          </>
        }
      />
    </>
  );
}
