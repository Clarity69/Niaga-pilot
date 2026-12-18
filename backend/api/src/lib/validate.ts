import { z } from 'zod';
import { HttpError } from './http.js';

// Pesan validasi bawaan zod dalam Bahasa Indonesia.
z.config(z.locales.id());

/** Validasi input dengan zod; gagal → 400 dengan pesan pertama yang mudah dipahami. */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    // Kolom yang tidak boleh dikirim (mis. "stock" saat mengubah produk)
    if (issue.code === 'unrecognized_keys') {
      throw new HttpError(
        400,
        `Kolom ${issue.keys.map((k) => `"${k}"`).join(', ')} tidak dapat diubah lewat permintaan ini.`,
      );
    }
    const field = issue.path.join('.');
    throw new HttpError(
      400,
      field ? `Input "${field}" tidak valid: ${issue.message}` : issue.message,
    );
  }
  return result.data;
}

export const uuid = z.uuid({ message: 'ID tidak valid' });
export const idParam = z.object({ id: uuid });
