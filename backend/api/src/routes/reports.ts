import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { unwrap } from '../lib/db.js';
import { HttpError } from '../lib/http.js';
import { generateReport } from '../lib/reports.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { idParam, parse } from '../lib/validate.js';
import { rateLimit } from '../lib/rateLimit.js';
import { requireAuth } from '../middleware/auth.js';

/**
 * Laporan (PDF/CSV) di bucket privat `reports`. Owner & Staff boleh membuat dan mengunduh
 * laporan bisnisnya sendiri (bukan aksi kritis: hanya membaca data). Unduhan lewat signed URL
 * berumur pendek yang dibuat server, sehingga bucket tetap privat.
 */
export const reportsRouter = Router();
reportsRouter.use(requireAuth);

// GET /api/reports → daftar laporan terbaru (+ instruksi agent bila dibuat agent)
reportsRouter.get('/', async (req, res) => {
  const rows = unwrap(
    await supabaseAdmin
      .from('reports')
      .select('id, run_id, title, file_path, format, created_at, run:agent_runs(instruction)')
      .eq('business_id', req.auth!.businessId)
      .order('created_at', { ascending: false })
      .limit(100),
  );
  res.json({
    data: rows.map(({ run, ...r }) => ({
      ...r,
      instruction: (run as { instruction?: string } | null)?.instruction ?? null,
    })),
  });
});

// POST /api/reports { period_days } → buat PDF + CSV sekarang
// Membuat PDF cukup berat: batasi 10 laporan per 10 menit per usaha
const reportLimit = rateLimit({
  windowMs: 10 * 60_000,
  max: 10,
  key: (req) => req.auth!.businessId,
  message: 'Terlalu banyak laporan dibuat. Coba lagi beberapa menit lagi.',
});

reportsRouter.post('/', reportLimit, async (req, res) => {
  const body = parse(
    z.object({ period_days: z.union([z.literal(7), z.literal(30), z.literal(90)]) }),
    req.body,
  );
  const auth = req.auth!;
  const report = await generateReport({
    businessId: auth.businessId,
    days: body.period_days,
    createdBy: auth.fullName,
  });
  await audit(auth, 'report.generated', {
    title: report.title,
    report_ids: report.files.map((f) => f.id),
  });
  res.status(201).json({ data: report });
});

// GET /api/reports/:id/download → { url } signed URL 2 menit
reportsRouter.get('/:id/download', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const r = unwrap(
    await supabaseAdmin
      .from('reports')
      .select('title, file_path, format')
      .eq('id', id)
      .eq('business_id', req.auth!.businessId)
      .maybeSingle(),
    'Laporan tidak ditemukan.',
  );
  const filename = `${r.title.replace(/[^\w\- ()]+/g, '').trim()}.${r.format}`;
  const { data, error } = await supabaseAdmin.storage
    .from('reports')
    .createSignedUrl(r.file_path, 120, { download: filename });
  if (error || !data) throw new HttpError(404, 'File laporan tidak ditemukan di penyimpanan.');
  res.json({ url: data.signedUrl, filename });
});
