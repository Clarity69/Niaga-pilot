import { formatNumber, formatRupiah } from '../../lib/format';

type Any = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);
const list = (v: unknown) => (Array.isArray(v) ? (v as Any[]) : []);

/** Nama tool dalam bahasa manusia (nama teknis tetap ditampilkan dengan font mono). */
export const TOOL_LABEL: Record<string, string> = {
  get_production_context: 'Baca penjualan, pesanan, dan sisa',
  create_draft_plan: 'Hitung draf rencana produksi',
  request_production_plan: 'Ajukan rencana produksi',
  get_sales_summary: 'Ringkasan penjualan',
  get_top_products: 'Produk teratas/terlemah',
  get_stock_levels: 'Cek stok',
  classify_products: 'Klasifikasi produk (model ML)',
  forecast_stockout: 'Prediksi stok habis',
  get_sales_by_area: 'Penjualan per area',
  get_suppliers: 'Daftar supplier',
  generate_report: 'Buat laporan',
  create_draft_po: 'Buat draf PO',
  create_draft_promo: 'Buat draf promo',
  request_send_po: 'Ajukan kirim PO',
  request_apply_promo: 'Ajukan promo',
  request_update_price: 'Ajukan ubah harga',
  request_adjust_stock: 'Ajukan koreksi stok',
};

const short = (v: unknown): string => {
  if (typeof v === 'string')
    return /^[0-9a-f-]{36}$/i.test(v)
      ? `${v.slice(0, 8)}…`
      : v.length > 40
        ? `${v.slice(0, 40)}…`
        : v;
  if (Array.isArray(v)) return `[${v.length} item]`;
  if (v && typeof v === 'object') return '{…}';
  return String(v);
};

/** Input ringkas: "period_days: 7, order: decline". */
export function briefInput(input: Any | null): string {
  if (!input || Object.keys(input).length === 0) return 'tanpa argumen';
  return Object.entries(input)
    .map(([k, v]) => `${k}: ${short(v)}`)
    .join(', ');
}

/** Output ringkas (angka utama) per tool. */
export function briefOutput(tool: string, out: Any | null): string {
  if (!out) return '';
  if (out.error) return String(out.error);
  switch (tool) {
    case 'get_production_context':
    case 'create_draft_plan':
      return `${String(out.target_text)}: ${formatNumber(n(out.total))} buah, ${list(out.recorded_orders).length + list(out.extra_orders).length} pesanan`;
    case 'get_sales_summary': {
      const pct = out.revenue_change_pct;
      return `Omzet ${formatRupiah(n(out.revenue))}${pct != null ? ` (${n(pct) > 0 ? '+' : ''}${formatNumber(n(pct))}%)` : ''}, ${formatNumber(n(out.transactions))} transaksi`;
    }
    case 'get_top_products':
      return list(out.products)
        .slice(0, 3)
        .map(
          (p) =>
            `${String(p.name)} ${formatNumber(n(p.units))}${p.units_prev != null ? ` (lalu ${formatNumber(n(p.units_prev))})` : ''}`,
        )
        .join(', ');
    case 'get_stock_levels': {
      const ps = list(out.products);
      return `${ps.length} produk${ps.length && ps.length <= 4 ? `: ${ps.map((p) => `${String(p.name)} ${formatNumber(n(p.stock))}`).join(', ')}` : ''}`;
    }
    case 'classify_products': {
      const c = (out.counts as Any) ?? {};
      return Object.entries(c)
        .map(([k, v]) => `${formatNumber(n(v))} ${k.replace('_', ' ')}`)
        .join(', ');
    }
    case 'forecast_stockout':
      return list(out.products)
        .slice(0, 3)
        .map(
          (p) =>
            `${String(p.name)}: ${p.days_left == null ? '—' : `±${formatNumber(n(p.days_left))} hari`}`,
        )
        .join(', ');
    case 'get_sales_by_area':
      return list(out.areas)
        .slice(0, 3)
        .map((a) => `${String(a.area)} ${formatRupiah(n(a.revenue))}`)
        .join(', ');
    case 'get_suppliers':
      return `${list(out.suppliers).length} supplier`;
    case 'create_draft_po':
      return `Draf PO ${formatRupiah(n(out.total))} ke ${String((out.supplier as Any)?.name ?? '')}`;
    case 'create_draft_promo':
      return `Draf diskon ${formatNumber(n(out.discount_pct))}% untuk ${String((out.product as Any)?.name ?? '')}`;
    default:
      return tool.startsWith('request_') ? 'Diajukan ke pemilik untuk disetujui' : '';
  }
}
