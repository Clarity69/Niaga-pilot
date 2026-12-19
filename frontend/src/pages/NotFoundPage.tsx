import { Compass } from '../components/icons';
import { Link } from 'react-router';
import { EmptyState } from '../components/ui/EmptyState';

export default function NotFoundPage() {
  return (
    <EmptyState
      icon={Compass}
      title="Halaman tidak ditemukan"
      description="Alamat yang Anda buka tidak tersedia."
      action={
        <Link to="/dashboard" className="font-semibold text-primary-600 underline">
          Kembali ke <em>dashboard</em>
        </Link>
      }
    />
  );
}
