import { randomUUID } from 'node:crypto';
import PDFDocument from 'pdfkit';
import { unwrap } from './db.js';
import { supabaseAdmin } from './supabase.js';

/**
 * Laporan penjualan & stok (PDF + CSV) → Storage bucket privat `reports` + tabel `reports`.
 * Dipakai oleh tool agent `generate_report` (via /internal/reports) dan tombol "Buat laporan"
 * di halaman Laporan, sehingga angkanya selalu sama dengan Dashboard (fungsi SQL yang sama).
 */

import { brandFor } from './brand.js';
const TZ = 'Asia/Makassar';
const BASE_COLOR = {
  primary: '#2f6a45',
  accent: '#9d6730',
  ink: '#1f2620',
  muted: '#626a62',
  border: '#dfe2dc',
  canvas: '#f7f8f5',
  danger: '#b3372b',
  success: '#2f6a45',
};

type Summary = {
  revenue: number;
  revenue_prev: number;
  transactions: number;
  transactions_prev: number;
  units: number;
  units_prev: number;
  avg_ticket: number;
  period_start: string;
};
type TrendRow = { day: string; revenue: number; transactions: number };
type TopRow = {
  product_id: string;
  sku: string;
  name: string;
  category: string;
  stock: number;
  min_stock: number;
  units: number;
  revenue: number;
  units_prev: number;
};
type CategoryRow = { category: string; units: number; revenue: number };
type StockRow = {
  product_id: string;
  name: string;
  unit: string;
  stock: number;
  min_stock: number;
  avg_daily: number;
  days_left: number | null;
  status: string;
};

export type ReportResult = {
  title: string;
  period: { days: number; from: string; to: string };
  files: { id: string; format: 'pdf' | 'csv'; file_path: string }[];
  highlights: {
    revenue: number;
    revenue_change_pct: number | null;
    transactions: number;
    top_products: string[];
    needs_restock: string[];
  };
};

// ---------------------------------------------------------------- format (Indonesia, WITA)

const num = (v: number) => new Intl.NumberFormat('id-ID').format(Math.round(v));
const rp = (v: number) => `Rp${num(v)}`;
const pct = (cur: number, prev: number) =>
  prev ? Math.round(((cur - prev) / prev) * 1000) / 10 : null;
const signed = (p: number | null) =>
  p == null ? '' : `${p > 0 ? '+' : ''}${String(p).replace('.', ',')}%`;
const dateFmt = (d: Date, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('id-ID', { timeZone: TZ, ...opts }).format(d);
const dayLong = (d: Date) => dateFmt(d, { day: 'numeric', month: 'short', year: 'numeric' });
const STATUS_LABEL: Record<string, string> = {
  habis: 'Habis',
  kritis: 'Kritis',
  segera_habis: 'Segera habis',
  aman: 'Aman',
};

// ---------------------------------------------------------------- data

export async function collect(businessId: string, days: number) {
  const args = { p_business_id: businessId, p_days: days };
  const [biz, summary, trend, top, cats, stock] = await Promise.all([
    supabaseAdmin.from('businesses').select('name, city').eq('id', businessId).single(),
    supabaseAdmin.rpc('analytics_summary', args),
    supabaseAdmin.rpc('analytics_trend', args),
    supabaseAdmin.rpc('analytics_top_products', { ...args, p_limit: 200, p_order: 'desc' }),
    supabaseAdmin.rpc('analytics_by_category', args),
    supabaseAdmin.rpc('analytics_stockout', { p_business_id: businessId, p_days: 14 }),
  ]);
  return {
    business: unwrap(biz) as { name: string; city: string },
    summary: unwrap(summary) as Summary,
    trend: (unwrap(trend) as TrendRow[]).map((r) => ({
      ...r,
      revenue: Number(r.revenue),
      transactions: Number(r.transactions),
    })),
    top: (unwrap(top) as TopRow[]).map((r) => ({ ...r, revenue: Number(r.revenue) })),
    categories: (unwrap(cats) as CategoryRow[]).map((r) => ({ ...r, revenue: Number(r.revenue) })),
    stock: unwrap(stock) as StockRow[],
  };
}

type Data = Awaited<ReturnType<typeof collect>>;

// ---------------------------------------------------------------- PDF

export function buildPdf(d: Data, meta: { title: string; periodLabel: string; createdBy: string }) {
  // Warna & logo mengikuti identitas usaha bila ada (lib/brand.ts), selain itu gaya NiagaPilot
  const brand = brandFor(d.business.name);
  const COLOR = { ...BASE_COLOR, ...brand?.colors };
  const doc = new PDFDocument({
    size: 'A4',
    margin: 48,
    bufferPages: true,
    info: { Title: meta.title, Author: d.business.name, Creator: 'NiagaPilot' },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) =>
    doc.on('end', () => resolve(Buffer.concat(chunks))),
  );

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const bottom = () => doc.page.height - doc.page.margins.bottom - 24;
  const ensure = (h: number) => {
    if (doc.y + h > bottom()) doc.addPage();
  };
  const heading = (text: string) => {
    ensure(60);
    doc.moveDown(0.8).font('Helvetica-Bold').fontSize(13).fillColor(COLOR.ink).text(text, left);
    doc.moveDown(0.3);
  };

  /** Tabel sederhana: header berwarna, baris berselang, pindah halaman otomatis. */
  const table = (
    cols: { label: string; width: number; align?: 'left' | 'right' }[],
    rows: string[][],
    rowColor?: (i: number) => string | undefined,
  ) => {
    const rowH = 18;
    const drawHeader = () => {
      doc.rect(left, doc.y, width, rowH).fill(COLOR.primary);
      let x = left;
      const y = doc.y + 5;
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff');
      for (const c of cols) {
        doc.text(c.label, x + 4, y, {
          width: c.width - 8,
          align: c.align ?? 'left',
          lineBreak: false,
        });
        x += c.width;
      }
      doc.y = y - 5 + rowH;
    };
    ensure(rowH * 2);
    drawHeader();
    rows.forEach((r, i) => {
      if (doc.y + rowH > bottom()) {
        doc.addPage();
        drawHeader();
      }
      const top = doc.y;
      if (i % 2 === 1) doc.rect(left, top, width, rowH).fill(COLOR.canvas);
      let x = left;
      doc.font('Helvetica').fontSize(8.5);
      r.forEach((cell, j) => {
        const c = cols[j];
        doc
          .fillColor((j === r.length - 1 && rowColor?.(i)) || COLOR.ink)
          .text(cell, x + 4, top + 5, {
            width: c.width - 8,
            align: c.align ?? 'left',
            lineBreak: false,
            ellipsis: true,
          });
        x += c.width;
      });
      doc.y = top + rowH;
    });
    doc
      .moveTo(left, doc.y)
      .lineTo(left + width, doc.y)
      .strokeColor(COLOR.border)
      .lineWidth(0.5)
      .stroke();
    doc.x = left;
  };

  // Kop: logo usaha (atau nama usaha) di kiri, judul & periode rata kanan
  const created = `Dibuat ${dateFmt(new Date(), { dateStyle: 'long', timeStyle: 'short' })} WITA oleh ${meta.createdBy}`;
  doc.rect(0, 0, doc.page.width, 6).fill(COLOR.primary);
  const top = 30;
  let headH: number;
  if (brand?.drawLogo) {
    headH = brand.drawLogo(doc, left, top);
  } else {
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLOR.primary).text('NIAGAPILOT', left, top);
    doc
      .font('Helvetica-Bold')
      .fontSize(18)
      .fillColor(COLOR.ink)
      .text(d.business.name, left, top + 14);
    headH = 38;
  }
  const rightW = width * 0.55;
  const rightX = left + width - rightW;
  doc.font('Helvetica-Bold').fontSize(13).fillColor(COLOR.ink);
  doc.text(meta.title, rightX, top + 4, { width: rightW, align: 'right' });
  doc.font('Helvetica').fontSize(9).fillColor(COLOR.muted);
  doc.text(`${meta.periodLabel}, ${d.business.name}, ${d.business.city}`, rightX, doc.y + 2, {
    width: rightW,
    align: 'right',
  });
  doc.text(created, rightX, doc.y + 1, { width: rightW, align: 'right' });
  const ruleY = Math.max(top + headH, doc.y) + 10;
  doc
    .moveTo(left, ruleY)
    .lineTo(left + width, ruleY)
    .strokeColor(COLOR.primary)
    .lineWidth(1)
    .stroke();
  doc.x = left;
  doc.y = ruleY + 4;

  // KPI
  const s = d.summary;
  const kpis = [
    ['Omzet', rp(Number(s.revenue)), signed(pct(Number(s.revenue), Number(s.revenue_prev)))],
    ['Transaksi', num(s.transactions), signed(pct(s.transactions, s.transactions_prev))],
    ['Rata-rata per transaksi', rp(Number(s.avg_ticket)), ''],
    ['Unit terjual', num(s.units), signed(pct(s.units, s.units_prev))],
  ];
  doc.moveDown(1);
  const boxW = (width - 3 * 8) / 4;
  const boxY = doc.y;
  kpis.forEach(([label, value, change], i) => {
    const x = left + i * (boxW + 8);
    doc.roundedRect(x, boxY, boxW, 58, 6).fillAndStroke('#ffffff', COLOR.border);
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(COLOR.muted)
      .text(label, x + 8, boxY + 8, { width: boxW - 16 });
    doc
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(COLOR.ink)
      .text(value, x + 8, boxY + 22, { width: boxW - 16 });
    if (i !== 2) {
      const neg = change.startsWith('-');
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(neg ? COLOR.danger : change.startsWith('+') ? COLOR.success : COLOR.muted)
        .text(
          change ? `${change} vs periode lalu` : 'Belum ada data periode lalu',
          x + 8,
          boxY + 42,
          { width: boxW - 16 },
        );
    }
  });
  doc.y = boxY + 58;
  doc.x = left;

  // Tren harian (grafik batang)
  heading('Tren omzet harian');
  const chartH = 120;
  ensure(chartH + 30);
  const cy = doc.y;
  const max = Math.max(1, ...d.trend.map((t) => t.revenue));
  const slot = width / Math.max(1, d.trend.length);
  const barW = Math.max(2, slot * 0.7);
  doc
    .font('Helvetica')
    .fontSize(7)
    .fillColor(COLOR.muted)
    .text(rp(max), left, cy - 2);
  doc
    .moveTo(left, cy + chartH)
    .lineTo(left + width, cy + chartH)
    .strokeColor(COLOR.border)
    .stroke();
  const every = Math.ceil(d.trend.length / 15);
  d.trend.forEach((t, i) => {
    const h = (t.revenue / max) * (chartH - 14);
    const x = left + i * slot + (slot - barW) / 2;
    if (h > 0) doc.rect(x, cy + chartH - h, barW, h).fill(COLOR.primary);
    if (i % every === 0 || i === d.trend.length - 1) {
      const label = dateFmt(new Date(`${t.day}T12:00:00+08:00`), {
        day: 'numeric',
        month: 'short',
      });
      doc
        .fillColor(COLOR.muted)
        .fontSize(6.5)
        .text(label, x - 10, cy + chartH + 4, {
          width: barW + 20,
          align: 'center',
          lineBreak: false,
        });
    }
  });
  doc.y = cy + chartH + 18;
  doc.x = left;
  const closed = d.trend.filter((t) => t.transactions === 0).length;
  if (closed)
    doc
      .fontSize(7.5)
      .fillColor(COLOR.muted)
      .text(`${closed} hari tanpa transaksi (mis. toko tutup).`);

  // Produk terlaris
  heading('Produk terlaris');
  const best = d.top.filter((t) => t.units > 0).slice(0, 10);
  table(
    [
      { label: 'No', width: 26, align: 'right' },
      { label: 'Produk', width: 170 },
      { label: 'Kategori', width: 100 },
      { label: 'Unit', width: 50, align: 'right' },
      { label: 'Omzet', width: 85, align: 'right' },
      { label: 'Periode lalu', width: width - 431, align: 'right' },
    ],
    best.map((t, i) => [
      String(i + 1),
      t.name,
      t.category,
      num(t.units),
      rp(t.revenue),
      num(t.units_prev),
    ]),
  );

  // Per kategori
  heading('Penjualan per kategori');
  const totalRev = d.categories.reduce((a, c) => a + c.revenue, 0) || 1;
  table(
    [
      { label: 'Kategori', width: 220 },
      { label: 'Unit', width: 80, align: 'right' },
      { label: 'Omzet', width: 110, align: 'right' },
      { label: 'Porsi omzet', width: width - 410, align: 'right' },
    ],
    d.categories.map((c) => [
      c.category,
      num(c.units),
      rp(c.revenue),
      `${String(Math.round((c.revenue / totalRev) * 1000) / 10).replace('.', ',')}%`,
    ]),
  );

  // Stok
  heading('Stok minuman & barang lain yang perlu perhatian');
  const attention = d.stock.filter((r) => r.status !== 'aman');
  if (!attention.length) {
    doc.font('Helvetica').fontSize(9).fillColor(COLOR.ink).text('Semua stok aman.');
  } else {
    table(
      [
        { label: 'Produk', width: 170 },
        { label: 'Stok', width: 55, align: 'right' },
        { label: 'Minimum', width: 60, align: 'right' },
        { label: 'Laku/hari', width: 65, align: 'right' },
        { label: 'Perkiraan habis', width: 85, align: 'right' },
        { label: 'Status', width: width - 435 },
      ],
      attention.map((r) => [
        r.name,
        `${num(r.stock)} ${r.unit}`,
        num(r.min_stock),
        String(Number(r.avg_daily).toFixed(1)).replace('.', ','),
        r.days_left == null ? '-' : r.stock <= 0 ? 'sudah habis' : `±${num(r.days_left)} hari`,
        STATUS_LABEL[r.status] ?? r.status,
      ]),
      (i) => (['habis', 'kritis'].includes(attention[i].status) ? COLOR.danger : COLOR.accent),
    );
  }

  doc.moveDown(1.2);
  ensure(40);
  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor(COLOR.muted)
    .text(
      'Angka dihitung dari transaksi yang tercatat di NiagaPilot (zona waktu WITA). Perkiraan habis = stok ÷ rata-rata laku per hari selama 14 hari terakhir.',
      left,
      doc.y,
      { width },
    );

  // Nomor halaman
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    // Footer ditulis di area margin bawah; matikan margin sementara agar tidak memicu halaman baru
    const margin = doc.page.margins.bottom;
    const y = doc.page.height - margin + 14;
    doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(7.5).fillColor(COLOR.muted);
    doc.text(`${d.business.name}, ${meta.title}. Disusun dengan NiagaPilot`, left, y, {
      width: (width * 2) / 3,
      lineBreak: false,
    });
    doc.text(`Halaman ${i + 1} dari ${range.count}`, left + (width * 2) / 3, y, {
      width: width / 3,
      align: 'right',
      lineBreak: false,
    });
    doc.page.margins.bottom = margin;
  }
  doc.end();
  return done;
}

// ---------------------------------------------------------------- CSV

/** CSV per produk. Pemisah `;` dan BOM UTF-8 agar langsung rapi di Excel berbahasa Indonesia. */
function buildCsv(
  d: Data,
  products: {
    id: string;
    sku: string;
    name: string;
    category: string;
    unit: string;
    stock: number;
    min_stock: number;
  }[],
) {
  const top = new Map(d.top.map((t) => [t.product_id, t]));
  const st = new Map(d.stock.map((s) => [s.product_id, s]));
  const esc = (v: string | number) => {
    // Teks berawalan = + - @ dibaca Excel sebagai rumus; tanda kutip membuatnya tetap teks
    const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'SKU',
    'Produk',
    'Kategori',
    'Satuan',
    'Unit terjual',
    'Omzet (Rp)',
    'Unit periode lalu',
    'Stok',
    'Stok minimum',
    'Status stok',
  ];
  const rows = products
    .map((p) => {
      const t = top.get(p.id);
      return { p, units: t?.units ?? 0, revenue: t?.revenue ?? 0, prev: t?.units_prev ?? 0 };
    })
    .sort((a, b) => b.revenue - a.revenue)
    .map(({ p, units, revenue, prev }) => [
      p.sku,
      p.name,
      p.category,
      p.unit,
      units,
      Math.round(revenue),
      prev,
      p.stock,
      p.min_stock,
      STATUS_LABEL[st.get(p.id)?.status ?? 'aman'] ?? 'Aman',
    ]);
  return Buffer.from(
    '\uFEFF' + [header, ...rows].map((r) => r.map(esc).join(';')).join('\r\n') + '\r\n',
    'utf8',
  );
}

// ---------------------------------------------------------------- utama

export async function generateReport(opts: {
  businessId: string;
  days: number;
  runId?: string | null;
  createdBy: string;
}): Promise<ReportResult> {
  const { businessId, days } = opts;
  const [d, productsRes] = await Promise.all([
    collect(businessId, days),
    supabaseAdmin
      .from('products')
      .select('id, sku, name, category, unit, stock, min_stock')
      .eq('business_id', businessId)
      .eq('is_active', true),
  ]);
  const products = unwrap(productsRes);

  const from = new Date(d.summary.period_start);
  const to = new Date();
  const periodRange = `${dayLong(from)} – ${dayLong(to)}`;
  const periodLabel = `${periodRange} (${days} hari)`;
  const title = `Laporan Penjualan & Stok ${days} Hari`;

  const [pdf, csv] = [
    await buildPdf(d, { title, periodLabel, createdBy: opts.createdBy }),
    buildCsv(d, products),
  ];

  const stamp = dateFmt(to, { year: 'numeric', month: '2-digit', day: '2-digit' })
    .split('/')
    .reverse()
    .join('-');
  const base = `${businessId}/${stamp}-penjualan-${days}hari-${randomUUID().slice(0, 8)}`;
  const files: ReportResult['files'] = [];
  const uploaded: string[] = [];
  try {
    for (const [format, body, type] of [
      ['pdf', pdf, 'application/pdf'],
      ['csv', csv, 'text/csv; charset=utf-8'],
    ] as const) {
      const path = `${base}.${format}`;
      const { error } = await supabaseAdmin.storage
        .from('reports')
        .upload(path, body, { contentType: type, upsert: false });
      if (error) throw new Error(`Gagal menyimpan file laporan: ${error.message}`);
      uploaded.push(path);
      const row = unwrap(
        await supabaseAdmin
          .from('reports')
          .insert({
            business_id: businessId,
            run_id: opts.runId ?? null,
            title: `${title} · ${periodRange}`,
            file_path: path,
            format,
          })
          .select('id')
          .single(),
      );
      files.push({ id: row.id, format, file_path: path });
    }
  } catch (e) {
    // Jangan tinggalkan file/baris setengah jadi
    if (uploaded.length) await supabaseAdmin.storage.from('reports').remove(uploaded);
    if (files.length)
      await supabaseAdmin
        .from('reports')
        .delete()
        .in(
          'id',
          files.map((f) => f.id),
        );
    throw e;
  }

  return {
    title: `${title} · ${periodRange}`,
    period: { days, from: from.toISOString(), to: to.toISOString() },
    files,
    highlights: {
      revenue: Number(d.summary.revenue),
      revenue_change_pct: pct(Number(d.summary.revenue), Number(d.summary.revenue_prev)),
      transactions: d.summary.transactions,
      top_products: d.top
        .filter((t) => t.units > 0)
        .slice(0, 3)
        .map((t) => t.name),
      needs_restock: d.stock
        .filter((r) => ['habis', 'kritis'].includes(r.status))
        .map((r) => r.name),
    },
  };
}
