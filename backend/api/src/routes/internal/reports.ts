import { Router } from 'express';
import { z } from 'zod';
import { auditAgent } from '../../lib/audit.js';
import { generateReport } from '../../lib/reports.js';
import { parse } from '../../lib/validate.js';

export const reportsInternal = Router();

// POST /internal/reports { period_days } → PDF + CSV di Storage + baris reports (run_id = run agent)
reportsInternal.post('/reports', async (req, res) => {
  const body = parse(
    z.object({ period_days: z.number().int().min(1).max(90).default(7) }),
    req.body,
  );
  const { businessId, runId } = req.internal!;
  const report = await generateReport({
    businessId,
    days: body.period_days,
    runId,
    createdBy: 'AI agent NiagaPilot',
  });
  await auditAgent(businessId, runId, 'report.generated', {
    title: report.title,
    report_ids: report.files.map((f) => f.id),
  });
  res.status(201).json({
    report_id: report.files.find((f) => f.format === 'pdf')?.id,
    title: report.title,
    files: report.files.map((f) => ({ id: f.id, format: f.format })),
    highlights: report.highlights,
  });
});
