import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { useAuth } from './useAuth';

// Pelindung rute: hanya user yang sudah masuk (dan profilnya termuat) yang bisa melihat halaman aplikasi.
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, error, retry, signOut } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div
        className="flex min-h-screen items-center justify-center gap-2 text-ink-500"
        role="status"
      >
        <Loader2 className="animate-spin text-primary-600" size={20} aria-hidden />
        <span className="text-sm">Memuat data usaha…</span>
      </div>
    );
  }
  if (status === 'signedOut') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (status === 'error') {
    return (
      <div className="mx-auto max-w-md p-6 pt-24">
        <ErrorBanner message={error ?? 'Terjadi kesalahan.'} onRetry={retry} />
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-4 text-sm text-primary-600 underline focus-visible:ring-2 focus-visible:ring-primary-600"
        >
          Keluar dan masuk dengan akun lain
        </button>
      </div>
    );
  }
  return <>{children}</>;
}
