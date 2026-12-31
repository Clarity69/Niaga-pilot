import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

export const meRouter = Router();

// Profil user yang login + data usahanya. Dipakai frontend untuk header, sidebar, dan cek role.
// Data usaha sudah dimuat (dan di-cache singkat) oleh requireAuth, jadi tidak ada query tambahan.
meRouter.get('/', requireAuth, (req, res) => {
  const auth = req.auth!;
  res.json({
    user: { id: auth.userId, fullName: auth.fullName, role: auth.role },
    business: auth.business,
  });
});
