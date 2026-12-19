// Identitas visual usaha untuk dokumen yang dibuat NiagaPilot (laporan PDF, dll.).
// Usaha tanpa entri di sini memakai gaya NiagaPilot. Logo digambar ulang sebagai vektor
// dari papan nama toko (dipakai dengan izin pemilik usaha), bukan foto.
import type PDFDocument from 'pdfkit';

type Doc = InstanceType<typeof PDFDocument>;

export type Brand = {
  /** Warna utama (kop, tabel, grafik) dan warna kedua (aksen kecil). */
  colors: { primary: string; accent: string };
  /** Menggambar logo dengan sudut kiri atas di (x, y); mengembalikan tinggi yang dipakai. */
  drawLogo?: (doc: Doc, x: number, y: number) => number;
};

// Daun Hugo: elips runcing miring dengan tulang daun terang (kotak 24 x 14)
const LEAF = 'M0 13 C4 4 13 0 24 0 C21 8 13 14 2 14 Z';
const VEIN = 'M8 9.6 C11.5 7.4 14.5 6 18 4.8';

const HUGO: Brand = {
  colors: { primary: '#1f6a3a', accent: '#a8843a' },
  drawLogo(doc, x, y) {
    const green = '#1f6a3a';
    const gold = '#a8843a';
    const size = 30;
    doc.font('Times-Bold').fontSize(size).fillColor(green);
    const word = 'HUGO';
    const wordW = doc.widthOfString(word, { characterSpacing: 2 });
    doc.text(word, x, y + 8, { characterSpacing: 2, lineBreak: false });

    // Daun di atas kanan huruf O
    const oW = doc.widthOfString('O');
    doc.save();
    doc.translate(x + wordW - oW * 0.3, y - 5).scale(0.9);
    doc.path(LEAF).fill(green);
    doc.path(VEIN).lineWidth(1.4).lineCap('round').strokeColor('#ffffff').stroke();
    doc.restore();

    // "RUMAH ◆ AREM" berwarna emas, rata tengah di bawah HUGO
    const lineY = y + 8 + size * 0.95;
    doc.font('Times-Bold').fontSize(8.5).fillColor(gold);
    const a = 'RUMAH';
    const b = 'AREM';
    const sp = 1.6;
    const gap = 16;
    const aW = doc.widthOfString(a, { characterSpacing: sp });
    const bW = doc.widthOfString(b, { characterSpacing: sp });
    const start = x + (wordW - (aW + gap + bW)) / 2;
    doc.text(a, start, lineY, { characterSpacing: sp, lineBreak: false });
    const cx = start + aW + gap / 2;
    const cy = lineY + 3.6;
    doc.polygon([cx - 3, cy], [cx, cy - 2.4], [cx + 3, cy], [cx, cy + 2.4]).fill(gold);
    doc
      .fillColor(gold)
      .text(b, start + aW + gap, lineY, { characterSpacing: sp, lineBreak: false });
    return lineY + 12 - y;
  },
};

const BRANDS: Record<string, Brand> = {
  'hugo rumah arem arem': HUGO,
};

export function brandFor(businessName: string): Brand | null {
  return BRANDS[businessName.trim().toLowerCase()] ?? null;
}
