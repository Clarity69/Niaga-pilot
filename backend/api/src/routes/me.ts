import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { requireAuth } from '../middleware/auth.js';

export const meRouter = Router();

// Profil user yang login + data usahanya. Dipakai frontend untuk header, sidebar, dan cek role.
meRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const { data: business, error } = await supabaseAdmin
      .from('businesses')
      .select('id, name, city')
      .eq('id', auth.businessId)
      .single();
    if (error) throw error;
    res.json({
      user: { id: auth.userId, fullName: auth.fullName, role: auth.role },
      business,
    });
  } catch (err) {
    next(err);
  }
});
