import { env } from './env';

// Klien REST tipis ke backend Express. Semua data bisnis lewat sini (bukan langsung ke tabel).
export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${env.apiUrl}${path}`);
  if (!res.ok) throw new Error(`Permintaan ${path} gagal (${res.status})`);
  return res.json() as Promise<T>;
}
