import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from '../lib/api';
import { supabase } from '../lib/supabase';
import { AuthContext, type AuthState, type AuthStatus, type Me } from './context';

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

  const loadMe = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      setMe(await api<Me>('/api/me'));
      setStatus('ready');
    } catch (e) {
      // Token kedaluwarsa/tidak valid → kembali ke halaman masuk.
      if (e instanceof ApiError && e.status === 401) {
        await supabase.auth.signOut();
        setMe(null);
        setStatus('signedOut');
        return;
      }
      setError(e instanceof Error ? e.message : 'Gagal memuat profil.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session) void loadMe();
      else setStatus('signedOut');
    });
    // Sinkron jika user keluar (mis. dari tab lain) atau sesi berakhir.
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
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
