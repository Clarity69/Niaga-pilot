import { Construction } from 'lucide-react';
import { useAuth } from '../auth/useAuth';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { Term } from '../components/ui/Term';
import { formatDate } from '../lib/format';

// Placeholder — KPI, grafik, dan stok kritis dibangun pada fase F5.
export default function DashboardPage() {
  const { me } = useAuth();
  const firstName = me?.user.fullName.split(' ')[0] ?? '';
  return (
    <>
      <PageHeader
        title={<>Halo, {firstName}</>}
        description={
          <>
            Ringkasan usaha {me?.business.name} · {formatDate(new Date())}
          </>
        }
      />
      <EmptyState
        icon={Construction}
        title={
          <>
            <Term>Dashboard</Term> sedang disiapkan
          </>
        }
        description="KPI omzet, grafik tren, produk terlaris, dan stok kritis dibangun pada fase F5."
      />
    </>
  );
}
