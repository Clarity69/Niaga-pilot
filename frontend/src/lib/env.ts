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
  // Kredensial akun demo publik (opsional). Jika kosong, tombol "Masuk sebagai Demo" disembunyikan.
  demoOwner: {
    email: import.meta.env.VITE_DEMO_OWNER_EMAIL as string | undefined,
    password: import.meta.env.VITE_DEMO_OWNER_PASSWORD as string | undefined,
  },
  demoStaff: {
    email: import.meta.env.VITE_DEMO_STAFF_EMAIL as string | undefined,
    password: import.meta.env.VITE_DEMO_STAFF_PASSWORD as string | undefined,
  },
};
