import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import { config } from './config.js';

// Membuat aplikasi Express. Dipisah dari index.ts agar mudah diuji.
export function createApp() {
  const app = express();

  app.use(helmet());
  // Frontend berada di origin lain (decoupled), jadi CORS dibatasi ke origin yang terdaftar saja.
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'api' });
  });

  // 404 untuk rute yang tidak dikenal
  app.use((_req, res) => {
    res.status(404).json({ error: 'Rute tidak ditemukan' });
  });

  // Penanganan error terpusat: pesan manusiawi ke klien, detail di log server.
  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  };
  app.use(onError);

  return app;
}
