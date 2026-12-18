import {
  ArrowRight,
  ClipboardList,
  Compass,
  Crown,
  Hand,
  Loader2,
  UserRound,
  Wrench,
} from 'lucide-react';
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

  const roles = [
    demoOwner && {
      kind: 'owner' as const,
      icon: Crown,
      title: (
        <>
          Pemilik usaha (<Term>Owner</Term>)
        </>
      ),
      text: (
        <>
          Memberi instruksi ke <Term>agent</Term> dan menyetujui aksi penting.
        </>
      ),
      account: demoOwner,
      featured: true,
    },
    demoStaff && {
      kind: 'staff' as const,
      icon: UserRound,
      title: (
        <>
          Staf (<Term>Staff</Term>)
        </>
      ),
      text: <>Mencatat penjualan & stok, melihat dasbor. Tidak dapat menyetujui.</>,
      account: demoStaff,
      featured: false,
    },
  ].filter((r) => !!r);

  return (
    <main className="grid min-h-screen bg-canvas lg:grid-cols-2">
      {/* Panel penjelasan (layar lebar) */}
      <section className="hidden flex-col justify-between bg-gradient-to-br from-primary-700 via-primary-600 to-primary-700 p-12 text-white lg:flex">
        <div className="flex items-center gap-2 text-lg font-bold">
          <span className="rounded-xl bg-white/15 p-2">
            <Compass size={22} aria-hidden />
          </span>
          NiagaPilot
        </div>
        <div className="max-w-md">
          <h2 className="text-3xl font-bold leading-tight">
            <Term>Agent</Term> yang mengerjakan, Anda yang memutuskan.
          </h2>
          <ul className="mt-8 space-y-5 text-white/90">
            {[
              {
                key: 'plan',
                icon: ClipboardList,
                text: (
                  <>
                    Beri instruksi biasa, mis. “kenapa penjualan turun?”, lalu <Term>agent</Term>{' '}
                    menyusun rencana.
                  </>
                ),
              },
              {
                key: 'tools',
                icon: Wrench,
                text: (
                  <>
                    <Term>Agent</Term> membaca data penjualan & stok, lalu menyiapkan draf PO,
                    promo, atau laporan.
                  </>
                ),
              },
              {
                key: 'gate',
                icon: Hand,
                text: <>Aksi penting seperti mengirim PO baru dijalankan setelah Anda setujui.</>,
              },
            ].map((f) => (
              <li key={f.key} className="flex gap-3">
                <span className="mt-0.5 shrink-0 rounded-lg bg-white/15 p-1.5 text-accent-500">
                  <f.icon size={18} aria-hidden />
                </span>
                <span>{f.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/70">Demo: Hugo Rumah Arem Arem, Bontang.</p>
      </section>

      <div className="flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center text-center lg:items-start lg:text-left">
            <div className="mb-3 rounded-2xl bg-primary-600 p-3 text-white lg:hidden">
              <Compass size={28} aria-hidden />
            </div>
            <h1 className="text-2xl font-bold text-ink-900">Masuk ke NiagaPilot</h1>
            <p className="mt-1 text-sm text-ink-500">
              Asisten operasional UMKM: <Term>AI agent</Term> mengerjakan, Anda yang memutuskan.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
            {roles.length > 0 && (
              <>
                <p className="mb-3 text-sm font-semibold text-ink-900">
                  Coba langsung dengan akun demo
                </p>
                <div className="flex flex-col gap-3">
                  {roles.map((r) => (
                    <button
                      key={r.kind}
                      type="button"
                      disabled={pending !== null}
                      onClick={() => void doSignIn(r.kind, r.account.email!, r.account.password!)}
                      className={`group flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 disabled:cursor-not-allowed disabled:opacity-60 ${
                        r.featured
                          ? 'border-primary-600 bg-primary-50 hover:bg-primary-600/10'
                          : 'border-border bg-surface hover:border-primary-600 hover:bg-canvas'
                      }`}
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          r.featured ? 'bg-primary-600 text-white' : 'bg-canvas text-ink-500'
                        }`}
                      >
                        <r.icon size={20} aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-ink-900">{r.title}</span>
                        <span className="block text-xs text-ink-500">{r.text}</span>
                      </span>
                      {pending === r.kind ? (
                        <Loader2 size={18} className="animate-spin text-primary-600" aria-hidden />
                      ) : (
                        <ArrowRight
                          size={18}
                          className="text-ink-500 transition-transform group-hover:translate-x-0.5"
                          aria-hidden
                        />
                      )}
                    </button>
                  ))}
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
          <p className="mt-4 text-center text-xs leading-relaxed text-ink-500">
            Katalog & transaksi berasal dari kasir Hugo Rumah Arem Arem (dengan izin), dilengkapi
            data sintetis. Nama pelanggan, <Term>supplier</Term>, dan akun demo fiktif.
          </p>
        </div>
      </div>
    </main>
  );
}
