import type { AuthContext } from '../middleware/auth.js';
import { supabaseAdmin } from './supabase.js';

/**
 * Catat aksi ke audit_logs. Kegagalan mencatat audit tidak menggagalkan aksi utama,
 * tetapi dilaporkan ke log server agar tidak diam-diam hilang.
 */
export async function audit(auth: AuthContext, action: string, detail: Record<string, unknown>) {
  const { error } = await supabaseAdmin.from('audit_logs').insert({
    business_id: auth.businessId,
    actor_type: 'user',
    actor_id: auth.userId,
    action,
    detail: { ...detail, role: auth.role, actor_name: auth.fullName },
  });
  if (error) console.error('Gagal mencatat audit log:', action, error);
}

/** Catat aksi yang dilakukan AI agent (actor_id = id agent run). */
export async function auditAgent(
  businessId: string,
  runId: string | null,
  action: string,
  detail: Record<string, unknown>,
) {
  const { error } = await supabaseAdmin.from('audit_logs').insert({
    business_id: businessId,
    actor_type: 'agent',
    actor_id: runId,
    action,
    detail,
  });
  if (error) console.error('Gagal mencatat audit log agent:', action, error);
}
