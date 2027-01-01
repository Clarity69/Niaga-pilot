// Environment variable frontend. Hanya kunci PUBLIK (publishable/anon key) yang boleh ada di sini —
// secret/service role key TIDAK PERNAH dipegang frontend (AGENT.md §3).
function required(name: string, value: string | undefined): string {
  if (!value)
    throw new Error(`Environment variable ${name} belum diisi. Lihat frontend/.env.example.`);
  return value;
}

export const env = {
  apiUrl: required('VITE_API_URL', import.meta.env.VITE_API_URL),
  supabaseUrl: required('VITE_SUPABASE_URL', import.meta.env.VITE_SUPABASE_URL),
  supabaseAnonKey: required('VITE_SUPABASE_ANON_KEY', import.meta.env.VITE_SUPABASE_ANON_KEY),
  // Kata sandi akun demo (opsional). Bila kosong, tombol masuk demo disembunyikan.
  // Nilai ini ikut ke browser, jadi hanya untuk usaha demo berisi data sintetis.
  demoPassword: (import.meta.env.VITE_DEMO_PASSWORD as string | undefined) || null,
  // Fitur lama di luar alur inti: pelanggan & peta, supplier & PO, klasifikasi.
  legacy: import.meta.env.VITE_LEGACY_FEATURES === 'true',
};
