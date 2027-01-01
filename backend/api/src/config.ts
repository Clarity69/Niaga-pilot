import { z } from 'zod';

// Validasi environment variable saat start. Gagal cepat dengan pesan jelas jika salah isi.
const schema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  // Daftar origin frontend yang diizinkan, dipisah koma (frontend di-deploy terpisah).
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  SUPABASE_URL: z.url(),
  // Secret key Supabase (sb_secret_...) atau service_role legacy. Hanya di server.
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  AI_SERVICE_URL: z.url().default('http://localhost:8000'),
  INTERNAL_TOKEN: z.string().min(16).optional(),
  SUPPLIER_WEBHOOK_DEFAULT: z.url().optional(),
  // Fitur lama (pelanggan & peta, supplier & PO, klasifikasi ML) di luar alur inti. Mati = rutenya tidak ada.
  LEGACY_FEATURES: z.stringbool().default(false),
  // Batas instruksi agent per usaha per jam (melindungi kuota LLM pada akun demo publik).
  AGENT_RUNS_PER_HOUR: z.coerce.number().int().min(1).max(1000).default(12),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Environment variable tidak valid:', z.prettifyError(parsed.error));
  process.exit(1);
}

export const config = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGIN.split(',').map((o) => o.trim()),
};
