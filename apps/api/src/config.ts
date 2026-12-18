import { z } from 'zod';

// Validasi environment variable saat start. Gagal cepat dengan pesan jelas jika salah isi.
// Variabel Supabase/AI masih opsional di F1 dan akan diwajibkan saat fiturnya dibangun (F2–F3).
const schema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  // Daftar origin frontend yang diizinkan, dipisah koma (frontend di-deploy terpisah).
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  SUPABASE_URL: z.url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  AI_SERVICE_URL: z.url().default('http://localhost:8000'),
  INTERNAL_TOKEN: z.string().min(16).optional(),
  SUPPLIER_WEBHOOK_DEFAULT: z.url().optional(),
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
