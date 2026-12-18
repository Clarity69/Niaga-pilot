import { createClient } from '@supabase/supabase-js';
import { config } from '../config.js';

// Klien Supabase dengan hak service role (bypass RLS). HANYA dipakai di server.
// Karena bypass RLS, setiap query data bisnis WAJIB memfilter business_id milik user yang login.
export const supabaseAdmin = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
