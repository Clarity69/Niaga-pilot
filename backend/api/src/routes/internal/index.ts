import { Router } from 'express';
import { config } from '../../config.js';
import { requireInternal } from '../../middleware/internal.js';
import { analyticsInternal } from './analytics.js';
import { legacyActionsInternal } from './legacyActions.js';
import { productionInternal } from './production.js';
import { reportsInternal } from './reports.js';

/**
 * Endpoint internal untuk tool AI agent (AGENT.md §3, §5.2). Hanya AI service (X-Internal-Token).
 * Prinsip:
 * - Agent tidak pernah menulis SQL; setiap endpoint punya parameter tervalidasi.
 * - Angka penting (harga, modal, total) selalu dihitung server, bukan diambil dari LLM.
 * - Agent hanya boleh membuat DRAF dan PERMINTAAN persetujuan (pending_actions);
 *   eksekusi aksi kritis hanya lewat /api/approvals oleh owner (F8).
 */
export const internalRouter = Router();
internalRouter.use(requireInternal);
internalRouter.use(analyticsInternal, productionInternal, reportsInternal);
if (config.LEGACY_FEATURES) internalRouter.use(legacyActionsInternal);
