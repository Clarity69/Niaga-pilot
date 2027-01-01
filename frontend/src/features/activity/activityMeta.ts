import { formatDay, formatNumber, formatRupiah } from '../../lib/format';

/** Label aksi audit dalam Bahasa Indonesia. */
export const ACTION_LABEL: Record<string, string> = {
  'agent.run_started': 'Memberi instruksi ke agent',
  'approval.requested': 'Mengajukan persetujuan',
  'approval.approved': 'Menyetujui aksi',
  'approval.rejected': 'Menolak aksi',
  'action.executed': 'Aksi dijalankan',
  'action.failed': 'Aksi gagal dijalankan',
  'po.draft_created': 'Membuat draf PO',
  'po.received': 'Menerima barang PO',
  'promo.draft_created': 'Membuat draf promo',
  'report.generated': 'Membuat laporan',
  'sale.create': 'Mencatat penjualan',
  'sale.void': 'Membatalkan order',
  'production.record': 'Mencatat jumlah jadi',
  'production.void': 'Membatalkan catatan jumlah jadi',
  'day.close': 'Menutup hari',
  'day.reopen': 'Membuka kembali tutup hari',
  'order.create': 'Mencatat pesanan khusus',
  'order.update': 'Mengubah pesanan khusus',
  'order.complete': 'Menyerahkan pesanan khusus',
  'order.cancel': 'Membatalkan pesanan khusus',
  'plan.draft_created': 'Menyusun draf rencana produksi',
  'plan.manual': 'Menetapkan rencana produksi sendiri',
  'approval.expired': 'Permintaan persetujuan kedaluwarsa',
  'settings.update': 'Mengubah pengaturan usaha',
  'product.create': 'Menambah produk',
  'product.update': 'Mengubah produk',
  'product.deactivate': 'Menonaktifkan produk',
  'customer.create': 'Menambah pelanggan',
  'customer.update': 'Mengubah pelanggan',
  'customer.delete': 'Menghapus pelanggan',
  'supplier.create': 'Menambah supplier',
  'supplier.update': 'Mengubah supplier',
  'supplier.delete': 'Menghapus supplier',
  'stock.in': 'Mencatat stok masuk',
  'stock.out': 'Mencatat stok keluar',
  'stock.adjust': 'Mengoreksi stok',
};

const ACTION_TYPE: Record<string, string> = {
  approve_production_plan: 'rencana produksi',
  send_po: 'kirim PO',
  apply_promo: 'terapkan promo',
  update_price: 'ubah harga',
  adjust_stock: 'koreksi stok',
};

type Any = Record<string, unknown>;

/** Ringkasan satu baris dari detail audit (hanya kolom yang dikenal, tanpa ID mentah). */
export function describe(action: string, d: Any | null): string {
  if (!d) return '';
  const parts: string[] = [];
  if (typeof d.instruction === 'string') parts.push(`“${d.instruction}”`);
  if (typeof d.title === 'string') parts.push(d.title);
  if (typeof d.action_type === 'string') parts.push(ACTION_TYPE[d.action_type] ?? d.action_type);
  if (typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
    parts.push(`untuk ${formatDay(d.date)}`);
  if (typeof d.name === 'string') parts.push(d.name);
  const sup = d.supplier as Any | undefined;
  if (sup && typeof sup.name === 'string') parts.push(`ke ${sup.name}`);
  if (typeof d.total === 'number') parts.push(formatRupiah(d.total));
  if (typeof d.item_count === 'number') parts.push(`${formatNumber(d.item_count)} item`);
  if (typeof d.kept === 'number') parts.push(`sisa bagus ${formatNumber(d.kept)}`);
  if (typeof d.wasted === 'number') parts.push(`dibuang ${formatNumber(d.wasted)}`);
  if (Array.isArray(d.differences) && d.differences.length)
    parts.push(
      `selisih: ${(d.differences as { name: string; qty: number }[]).map((x) => `${x.name} ${x.qty > 0 ? '+' : ''}${x.qty}`).join(', ')}`,
    );
  if (typeof d.qty === 'number') parts.push(`${formatNumber(d.qty)} unit`);
  if (typeof d.new_stock === 'number') parts.push(`stok jadi ${formatNumber(d.new_stock)}`);
  if (typeof d.discount_pct === 'number') parts.push(`diskon ${formatNumber(d.discount_pct)}%`);
  if (typeof d.note === 'string' && d.note) parts.push(`alasan: “${d.note}”`);
  if (typeof d.reason === 'string' && action === 'approval.requested')
    parts.push(`alasan: “${d.reason}”`);
  if (typeof d.error === 'string') parts.push(d.error);
  const r = d.result as Any | undefined;
  if (r && typeof r.sent_to === 'string') parts.push(`terkirim ke ${r.sent_to}`);
  return parts.join(' · ');
}
