import { Compass, Crown, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { Button } from '../components/ui/Button';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Term } from '../components/ui/Term';
import { env } from '../lib/env';

type Pending = 'form' | 'owner' | 'staff' | null;

export default function LoginPage() {
  const { status, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);

  if (status === 'ready') return <Navigate to={from} replace />;

  async function doSignIn(kind: Pending, e: string, p: string) {
    setPending(kind);
    setError(null);
    try {
      await signIn(e, p);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setPending(null);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void doSignIn('form', email.trim(), password);
  }

  const demoOwner = env.demoOwner.email && env.demoOwner.password ? env.demoOwner : null;
  const demoStaff = env.demoStaff.email && env.demoStaff.password ? env.demoStaff : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 rounded-2xl bg-primary-600 p-3 text-white">
            <Compass size={28} aria-hidden />
          </div>
          <h1 className="text-2xl font-bold text-ink-900">NiagaPilot</h1>
          <p className="mt-1 text-sm text-ink-500">
            Asisten operasional UMKM: <Term>AI agent</Term> mengerjakan, Anda yang memutuskan.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          {(demoOwner || demoStaff) && (
            <>
              <p className="mb-3 text-sm font-semibold text-ink-900">
                Coba langsung dengan akun demo
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {demoOwner && (
                  <Button
                    icon={<Crown size={18} aria-hidden />}
                    loading={pending === 'owner'}
                    disabled={pending !== null}
                    onClick={() => void doSignIn('owner', demoOwner.email!, demoOwner.password!)}
                  >
                    Masuk sebagai Demo <Term>Owner</Term>
                  </Button>
                )}
                {demoStaff && (
                  <Button
                    variant="outline"
                    icon={<UserRound size={18} aria-hidden />}
                    loading={pending === 'staff'}
                    disabled={pending !== null}
                    onClick={() => void doSignIn('staff', demoStaff.email!, demoStaff.password!)}
                  >
                    Masuk sebagai Demo <Term>Staff</Term>
                  </Button>
                )}
              </div>
              <div className="my-5 flex items-center gap-3 text-xs text-ink-500">
                <span className="h-px flex-1 bg-border" /> atau masuk dengan email{' '}
                <span className="h-px flex-1 bg-border" />
              </div>
            </>
          )}

          <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-900">
              Email
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-11 rounded-xl border border-border px-3 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                placeholder="nama@usaha.id"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-900">
              Kata sandi
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-11 rounded-xl border border-border px-3 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
              />
            </label>
            {error && <ErrorBanner message={error} />}
            <Button
              type="submit"
              loading={pending === 'form'}
              disabled={pending !== null || !email || !password}
            >
              Masuk
            </Button>
          </form>
        </div>
        <p className="mt-4 text-center text-xs text-ink-500">
          Semua data di aplikasi demo ini fiktif (sintetis).
        </p>
      </div>
    </main>
  );
}
