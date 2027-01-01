import { config } from '../config.js';
import { HttpError } from './http.js';

// Layanan gratis yang tertidur butuh sekitar satu menit untuk bangun; batas pendek akan menggagalkannya.
const AI_TIMEOUT_MS = 75_000;

/** Panggilan Express → AI service (FastAPI) dengan header X-Internal-Token. */
export async function callAi<T>(
  path: string,
  body: unknown,
  timeoutMs = AI_TIMEOUT_MS,
): Promise<T> {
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

/** 'gemini' | 'simulasi' | 'offline': supaya aplikasi jujur menampilkan apa yang menjalankan agent. */
export async function aiMode(): Promise<'gemini' | 'simulasi' | 'offline'> {
  try {
    const res = await fetch(new URL('/health', config.AI_SERVICE_URL), {
      signal: AbortSignal.timeout(2500),
    });
    const body = (await res.json()) as { mode?: string };
    return body.mode === 'simulasi' ? 'simulasi' : 'gemini';
  } catch {
    return 'offline';
  }
}
