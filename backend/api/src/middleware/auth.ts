import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../lib/http.js';
import { supabaseAdmin } from '../lib/supabase.js';

export type Role = 'owner' | 'staff';

export interface AuthContext {
  userId: string;
  businessId: string;
  role: Role;
  fullName: string;
  /** Ikut dimuat bersama profil (satu query) untuk GET /api/me. */
  business: { id: string; name: string; city: string };
}

// Menambahkan `req.auth` ke tipe Request Express.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

// Cache profil singkat agar tidak query database di setiap request.
// Role tetap dicek ulang dari database paling lambat tiap 30 detik.
const PROFILE_TTL_MS = 30_000;
const profileCache = new Map<string, { value: AuthContext; expires: number }>();

async function loadProfile(userId: string): Promise<AuthContext> {
  const cached = profileCache.get(userId);
  if (cached && cached.expires > Date.now()) return cached.value;

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('business_id, role, full_name, business:businesses (id, name, city)')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  // Relasi many-to-one: Supabase mengembalikan satu objek (tipe longgar tanpa generated types).
  const business = data?.business as unknown as AuthContext['business'] | null;
  if (!data?.business_id || !business)
    throw new HttpError(403, 'Akun ini belum terhubung ke usaha mana pun.');

  const value: AuthContext = {
    userId,
    businessId: data.business_id,
    role: data.role,
    fullName: data.full_name,
    business,
  };
  profileCache.set(userId, { value, expires: Date.now() + PROFILE_TTL_MS });
  return value;
}

/**
 * Wajib login. Memverifikasi JWT Supabase dari header `Authorization: Bearer <token>`,
 * lalu memuat business_id & role dari tabel profiles ke `req.auth`.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw new HttpError(401, 'Silakan masuk terlebih dahulu.');

    // getClaims memverifikasi tanda tangan JWT (memakai JWKS jika project memakai kunci asimetris).
    const { data, error } = await supabaseAdmin.auth.getClaims(token);
    const userId = data?.claims?.sub;
    if (error || !userId)
      throw new HttpError(401, 'Sesi tidak valid atau sudah berakhir. Silakan masuk lagi.');

    req.auth = await loadProfile(userId);
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Batasi rute untuk role tertentu. Dipakai untuk approval gate: hanya `owner`
 * yang boleh menyetujui/menolak aksi kritis. Ditegakkan di backend, bukan hanya di UI.
 */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(new HttpError(401, 'Silakan masuk terlebih dahulu.'));
    if (!roles.includes(req.auth.role)) {
      return next(new HttpError(403, 'Hanya pemilik usaha yang dapat melakukan aksi ini.'));
    }
    next();
  };
}
