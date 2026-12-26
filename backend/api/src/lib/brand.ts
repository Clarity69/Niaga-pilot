// Identitas visual usaha untuk dokumen yang dibuat NiagaPilot (laporan PDF, dll.).
// Usaha tanpa entri di sini memakai gaya NiagaPilot.
import type PDFDocument from 'pdfkit';

type Doc = InstanceType<typeof PDFDocument>;

export type Brand = {
  /** Warna utama (kop, tabel, grafik) dan warna kedua (aksen kecil). */
  colors: { primary: string; accent: string };
  /** Menggambar logo dengan sudut kiri atas di (x, y); mengembalikan tinggi yang dipakai. */
  drawLogo?: (doc: Doc, x: number, y: number) => number;
};

const BRANDS: Record<string, Brand> = {};

export function brandFor(businessName: string): Brand | null {
  return BRANDS[businessName.trim().toLowerCase()] ?? null;
}
