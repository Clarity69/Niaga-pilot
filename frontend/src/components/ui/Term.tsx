import type { ReactNode } from 'react';

/**
 * Istilah asing/teknis ditulis miring sesuai guidebook (Bahasa Indonesia yang baik dan benar,
 * istilah asing boleh dipakai dengan huruf miring). Contoh: <Term>dashboard</Term>.
 */
export function Term({ children }: { children: ReactNode }) {
  return <em className="italic">{children}</em>;
}
