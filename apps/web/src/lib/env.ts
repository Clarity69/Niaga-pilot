// Membaca environment variable frontend. Hanya kunci publik (anon key) yang boleh ada di sini —
// service role key TIDAK PERNAH dipegang frontend (AGENT.md §3).
function required(name: string, value: string | undefined): string {
  if (!value)
    throw new Error(`Environment variable ${name} belum diisi. Lihat apps/web/.env.example.`);
  return value;
}

export const env = {
  apiUrl: required('VITE_API_URL', import.meta.env.VITE_API_URL),
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
};
