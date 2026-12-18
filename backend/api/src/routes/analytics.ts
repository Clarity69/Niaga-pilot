import { Router } from 'express';
import { z } from 'zod';
import { unwrap } from '../lib/db.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';

/**
 * Endpoint analitik untuk Dashboard & Peta. Semua perhitungan ada di fungsi SQL
 * (supabase/migrations/*_analytics_functions.sql) agar angka sama persis dengan yang
 * dipakai tool agent nanti. Periode = N hari terakhir (rolling, zona WITA).
 */
export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);

const days = (def: number) => z.coerce.number().int().min(1).max(365).default(def);

// GET /api/analytics/summary?days=7 → KPI periode ini vs periode sebelumnya
analyticsRouter.get('/summary', async (req, res) => {
  const q = parse(z.object({ days: days(7) }), req.query);
  const data = unwrap(
    await supabaseAdmin.rpc('analytics_summary', {
      p_business_id: req.auth!.businessId,
      p_days: q.days,
    }),
  );
  res.json({ data });
});

// GET /api/analytics/trend?days=30 → omzet & transaksi per hari
analyticsRouter.get('/trend', async (req, res) => {
  const q = parse(z.object({ days: days(30) }), req.query);
  const data = unwrap(
    await supabaseAdmin.rpc('analytics_trend', {
      p_business_id: req.auth!.businessId,
      p_days: q.days,
    }),
  );
  res.json({ data });
});

// GET /api/analytics/top-products?days=7&limit=5&order=desc|asc
analyticsRouter.get('/top-products', async (req, res) => {
  const q = parse(
    z.object({
      days: days(7),
      limit: z.coerce.number().int().min(1).max(50).default(5),
      order: z.enum(['desc', 'asc']).default('desc'),
    }),
    req.query,
  );
  const data = unwrap(
    await supabaseAdmin.rpc('analytics_top_products', {
      p_business_id: req.auth!.businessId,
      p_days: q.days,
      p_limit: q.limit,
      p_order: q.order,
    }),
  );
  res.json({ data });
});

// GET /api/analytics/by-category?days=30
analyticsRouter.get('/by-category', async (req, res) => {
  const q = parse(z.object({ days: days(30) }), req.query);
  const data = unwrap(
    await supabaseAdmin.rpc('analytics_by_category', {
      p_business_id: req.auth!.businessId,
      p_days: q.days,
    }),
  );
  res.json({ data });
});

// GET /api/analytics/by-area?days=90 → agregat per area untuk peta
analyticsRouter.get('/by-area', async (req, res) => {
  const q = parse(z.object({ days: days(90) }), req.query);
  const data = unwrap(
    await supabaseAdmin.rpc('analytics_by_area', {
      p_business_id: req.auth!.businessId,
      p_days: q.days,
    }),
  );
  res.json({ data });
});

// GET /api/analytics/stockout?days=14 → perkiraan hari sampai stok habis per produk
analyticsRouter.get('/stockout', async (req, res) => {
  const q = parse(z.object({ days: days(14) }), req.query);
  const data = unwrap(
    await supabaseAdmin.rpc('analytics_stockout', {
      p_business_id: req.auth!.businessId,
      p_days: q.days,
    }),
  );
  res.json({ data });
});
