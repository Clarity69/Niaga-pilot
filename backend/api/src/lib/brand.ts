// Identitas visual usaha untuk dokumen yang dibuat NiagaPilot (laporan PDF, dll.).
// Usaha tanpa entri di sini memakai gaya NiagaPilot. Logo adalah file resmi dari pemilik usaha
// (dipakai dengan izin), disimpan di backend/api/assets.
import { fileURLToPath } from 'node:url';
import type PDFDocument from 'pdfkit';

type Doc = InstanceType<typeof PDFDocument>;

export type Brand = {
  /** Warna utama (kop, tabel, grafik) dan warna kedua (aksen kecil). */
  colors: { primary: string; accent: string };
  /** Menggambar logo dengan sudut kiri atas di (x, y); mengembalikan tinggi yang dipakai. */
  drawLogo?: (doc: Doc, x: number, y: number) => number;
};

// Path sama dari src/lib (dev) maupun dist/lib (build): ../../assets
const asset = (name: string) => fileURLToPath(new URL(`../../assets/${name}`, import.meta.url));

const HUGO: Brand = {
  colors: { primary: '#1f6a3a', accent: '#c9a13b' },
  drawLogo(doc, x, y) {
    const height = 44;
    doc.image(asset('hugo-logo.png'), x, y, { height });
    return height;
  },
};

const BRANDS: Record<string, Brand> = {
  'hugo rumah arem arem': HUGO,
};

export function brandFor(businessName: string): Brand | null {
  return BRANDS[businessName.trim().toLowerCase()] ?? null;
}
