import { createClient } from '@supabase/supabase-js';
import { env } from './env';

// Klien Supabase di browser: HANYA untuk Auth (login/sesi) dan Realtime.
// Data bisnis dibaca/ditulis lewat Express (lib/api.ts), bukan langsung ke tabel.
export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey);
