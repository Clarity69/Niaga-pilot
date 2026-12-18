import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { apiGet } from './lib/api';

type Health = { status: string; service: string };

// Halaman sementara F1: memastikan frontend dapat menjangkau backend secara terpisah.
// Akan diganti layout + routing pada F3.
export default function App() {
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [detail, setDetail] = useState('');

  useEffect(() => {
    apiGet<Health>('/health')
      .then((h) => {
        setState('ok');
        setDetail(`${h.service}: ${h.status}`);
      })
      .catch((e: Error) => {
        setState('error');
        setDetail(e.message);
      });
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-bold text-primary-600">NiagaPilot</h1>
      <p className="text-ink-500">Asisten operasional UMKM berbasis AI agent.</p>
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-5 shadow-sm">
        {state === 'loading' && (
          <Loader2 className="animate-spin text-info-600" size={20} aria-hidden />
        )}
        {state === 'ok' && <CheckCircle2 className="text-success-600" size={20} aria-hidden />}
        {state === 'error' && <XCircle className="text-danger-600" size={20} aria-hidden />}
        <span className="text-sm">
          {state === 'loading' && 'Memeriksa koneksi ke server…'}
          {state === 'ok' && `Server terhubung (${detail})`}
          {state === 'error' && `Server tidak terjangkau: ${detail}`}
        </span>
      </div>
    </main>
  );
}
