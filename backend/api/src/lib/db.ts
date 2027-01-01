import type { PostgrestError } from '@supabase/supabase-js';
import { HttpError } from './http.js';

/**
 * Ubah error Postgres/PostgREST menjadi HttpError dengan pesan manusiawi.
 * - P0001: error bisnis dari fungsi SQL kita (pesan sudah Bahasa Indonesia)
 * - 23505: data duplikat (mis. SKU sama)
 * - 23503: masih dipakai data lain (foreign key)
 * - 23514/22003: angka melanggar batas kolom
 * - PGRST116: data tidak ditemukan pada .single()
 */
export function dbError(
  error: PostgrestError,
  notFound = 'Data tidak ditemukan.',
): HttpError | PostgrestError {
  switch (error.code) {
    case 'P0001':
      return new HttpError(400, error.message);
    case '23505':
      return new HttpError(409, 'Data dengan kode yang sama sudah ada.');
    case '23503':
      return new HttpError(
        409,
        'Data ini masih dipakai oleh data lain sehingga tidak bisa dihapus.',
      );
    case '23514':
    case '22003':
      return new HttpError(400, 'Ada angka yang di luar batas wajar. Periksa lagi isiannya.');
    case 'PGRST116':
      return new HttpError(404, notFound);
    default:
      return error;
  }
}

/** Ambil `data` dari hasil query Supabase, atau lempar error yang sudah dipetakan. */
export function unwrap<T>(
  result: { data: T; error: PostgrestError | null },
  notFound?: string,
): NonNullable<T> {
  if (result.error) throw dbError(result.error, notFound);
  if (result.data === null || result.data === undefined)
    throw new HttpError(404, notFound ?? 'Data tidak ditemukan.');
  return result.data as NonNullable<T>;
}

/** Bersihkan kata kunci pencarian agar aman dipakai di filter PostgREST (.or / .ilike). */
export function searchTerm(q: unknown): string | null {
  if (typeof q !== 'string') return null;
  const cleaned = q
    .replace(/[^\p{L}\p{N}\s\-.&]/gu, '')
    .trim()
    .slice(0, 60);
  return cleaned || null;
}
