import { env } from './env';
import { supabase } from './supabase';

// Error dari backend dengan pesan yang aman ditampilkan ke pengguna.
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Klien REST ke backend Express. Otomatis menyertakan token sesi Supabase
 * (`Authorization: Bearer ...`) agar backend tahu siapa user dan role-nya.
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) headers.set('Authorization', `Bearer ${data.session.access_token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  let res: Response;
  try {
    res = await fetch(`${env.apiUrl}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(
      0,
      'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.',
    );
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, body?.error ?? `Permintaan gagal (kode ${res.status}).`);
  }
  return body as T;
}
