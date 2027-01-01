import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { HttpError } from './lib/http.js';
import { rateLimit } from './lib/rateLimit.js';
import { agentRouter } from './routes/agent.js';
import { analyticsRouter } from './routes/analytics.js';
import { activityRouter } from './routes/activity.js';
import { approvalsRouter } from './routes/approvals.js';
import { classificationRouter } from './routes/classification.js';
import { customersRouter } from './routes/customers.js';
import { ordersRouter } from './routes/orders.js';
import { productionRouter } from './routes/production.js';
import { settingsRouter } from './routes/settings.js';
import { meRouter } from './routes/me.js';
import { internalRouter } from './routes/internal/index.js';
import { productsRouter } from './routes/products.js';
import { purchaseOrdersRouter } from './routes/purchaseOrders.js';
import { reportsRouter } from './routes/reports.js';
import { salesRouter } from './routes/sales.js';
import { stockMovementsRouter } from './routes/stockMovements.js';
import { suppliersRouter } from './routes/suppliers.js';

// Membuat aplikasi Express. Dipisah dari index.ts agar mudah diuji.
export function createApp() {
  const app = express();

  app.use(helmet());
  // Frontend berada di origin lain (decoupled), jadi CORS dibatasi ke origin yang terdaftar saja.
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: '1mb' }));
  // Di belakang proxy hosting, IP klien ada di X-Forwarded-For
  if (config.NODE_ENV === 'production') app.set('trust proxy', 1);
  // Batas umum per IP untuk API publik
  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      max: 300,
      key: (req) => req.ip ?? 'unknown',
      message: 'Terlalu banyak permintaan. Coba lagi dalam satu menit.',
    }),
  );

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'api' });
  });

  app.use('/api/me', meRouter);
  if (config.LEGACY_FEATURES) app.use('/api/products/classification', classificationRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/stock-movements', stockMovementsRouter);
  app.use('/api/sales', salesRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/production', productionRouter);
  app.use('/api/settings', settingsRouter);
  if (config.LEGACY_FEATURES) {
    app.use('/api/customers', customersRouter);
    app.use('/api/suppliers', suppliersRouter);
    app.use('/api/purchase-orders', purchaseOrdersRouter);
  }
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/agent', agentRouter);
  app.use('/api/approvals', approvalsRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/activity', activityRouter);
  // Hanya untuk AI service (X-Internal-Token). Tidak perlu CORS karena tidak dipanggil browser.
  app.use('/internal', internalRouter);

  // 404 untuk rute yang tidak dikenal
  app.use((_req, res) => {
    res.status(404).json({ error: 'Rute tidak ditemukan' });
  });

  // Penanganan error terpusat: pesan manusiawi ke klien, detail di log server.
  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    // Badan permintaan rusak atau terlalu besar: kesalahan klien, bukan server
    if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
      res.status(err.status).json({ error: 'Permintaan tidak dapat dibaca.' });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan pada server. Coba lagi beberapa saat.' });
  };
  app.use(onError);

  return app;
}
