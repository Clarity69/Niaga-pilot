import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from '../lib/api';
import { supabase } from '../lib/supabase';
import { AuthContext, type AuthState, type AuthStatus, type Me } from './context';

// Profil terakhir disimpan di perangkat agar memuat ulang halaman langsung menampilkan aplikasi,
// tanpa menunggu GET /api/me (bisa beberapa detik). Profil tetap diambil ulang di belakang layar,
// dan role yang menentukan izin tetap diperiksa backend di setiap request.
const ME_KEY = 'niagapilot-me';

function readCachedMe(userId: string): Me | null {
  try {
    const raw = localStorage.getItem(ME_KEY);
    const cached = raw ? (JSON.parse(raw) as Me) : null;
    return cached?.user.id === userId ? cached : null;
  } catch {
    return null;
  }
}

function writeCachedMe(me: Me | null) {
  try {
    if (me) localStorage.setItem(ME_KEY, JSON.stringify(me));
    else localStorage.removeItem(ME_KEY);
  } catch {
    // Penyimpanan diblokir (mode privat): lanjut tanpa cache.
  }
}

/**
 * Menyimpan status login. Alurnya:
 * 1. Supabase Auth mengelola sesi (token) di browser.
 * 2. Setelah ada sesi, profil + role + usaha diambil dari backend (GET /api/me),
 *    karena role yang berlaku adalah yang diverifikasi backend.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** `background`: aplikasi sudah tampil dari cache; jangan kembali ke layar memuat. */
  const loadMe = useCallback(async (background = false) => {
    if (!background) {
      setStatus('loading');
      setError(null);
    }
    try {
      const fresh = await api<Me>('/api/me');
      writeCachedMe(fresh);
      setMe(fresh);
      setStatus('ready');
    } catch (e) {
      // Token kedaluwarsa/tidak valid → kembali ke halaman masuk.
      if (e instanceof ApiError && e.status === 401) {
        writeCachedMe(null);
        await supabase.auth.signOut();
        setMe(null);
        setStatus('signedOut');
        return;
      }
      // Gagal jaringan saat sudah tampil dari cache: tetap pakai data terakhir.
      if (background) return;
      setError(e instanceof Error ? e.message : 'Gagal memuat profil.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session) {
        setStatus('signedOut');
        return;
      }
      const cached = readCachedMe(data.session.user.id);
      if (cached) {
        setMe(cached);
        setStatus('ready');
      }
      void loadMe(!!cached);
    });
    // Sinkron jika user keluar (mis. dari tab lain) atau sesi berakhir.
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        writeCachedMe(null);
        setMe(null);
        setStatus('signedOut');
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadMe]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) {
        throw new Error(
          authError.message === 'Invalid login credentials'
            ? 'Email atau kata sandi salah.'
            : 'Gagal masuk. Coba lagi beberapa saat.',
        );
      }
      await loadMe();
    },
    [loadMe],
  );

  const signOut = useCallback(async () => {
    writeCachedMe(null);
    await supabase.auth.signOut();
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      status,
      me,
      error,
      isOwner: me?.user.role === 'owner',
      signIn,
      signOut,
      retry: () => void loadMe(),
    }),
    [status, me, error, signIn, signOut, loadMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
