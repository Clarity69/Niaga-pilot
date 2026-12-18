import { config } from '../config.js';
import { HttpError } from './http.js';

/** Panggilan Express → AI service (FastAPI) dengan header X-Internal-Token. */
export async function callAi<T>(path: string, body: unknown, timeoutMs = 10_000): Promise<T> {
  if (!config.INTERNAL_TOKEN) {
    throw new HttpError(503, 'Layanan AI belum dikonfigurasi (INTERNAL_TOKEN kosong).');
  }
  let res: Response;
  try {
    res = await fetch(new URL(path, config.AI_SERVICE_URL), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Token': config.INTERNAL_TOKEN },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    console.error('AI service tidak dapat dihubungi:', err);
    throw new HttpError(503, 'Layanan AI sedang tidak tersedia. Coba lagi beberapa saat.');
  }
  if (!res.ok) {
    console.error('AI service error', res.status, await res.text().catch(() => ''));
    throw new HttpError(502, 'Layanan AI mengembalikan kesalahan. Coba lagi beberapa saat.');
  }
  return (await res.json()) as T;
}
