import { Router } from 'express';
import { classifyCatalog } from '../lib/classification.js';
import { requireAuth } from '../middleware/auth.js';

/** GET /api/products/classification → label model untuk setiap produk aktif (owner & staff). */
export const classificationRouter = Router();
classificationRouter.use(requireAuth);

classificationRouter.get('/', async (req, res) => {
  const { model_version, results } = await classifyCatalog(req.auth!.businessId);
  res.json({
    model_version,
    data: results.map(({ product_id, label, confidence, reason }) => ({
      product_id,
      label,
      confidence,
      reason,
    })),
  });
});
