import { unwrap } from './db.js';
import { supabaseAdmin } from './supabase.js';

/**
 * Apakah kiriman ini sudah pernah tersimpan? Perangkat mengirim ulang `client_request_id` yang sama bila
 * jawaban pertama tidak sampai. Datanya dijaga indeks unik di database; pemeriksaan ini hanya mencegah
 * satu kejadian tercatat dua kali di log aktivitas.
 */
export async function alreadySaved(
  table: 'sales' | 'production_entries' | 'special_orders',
  businessId: string,
  clientRequestId: string,
): Promise<boolean> {
  const rows = unwrap(
    await supabaseAdmin
      .from(table)
      .select('id')
      .eq('business_id', businessId)
      .eq('client_request_id', clientRequestId)
      .limit(1),
  );
  return rows.length > 0;
}
