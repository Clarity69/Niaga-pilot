import { formatNumber, formatRupiah } from '../../lib/format';
import type { PendingAction } from '../../lib/types';

type Any = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);

/** Ringkasan hasil eksekusi untuk kartu yang sudah diputuskan. */
export function resultText(a: PendingAction): string | null {
  const r = a.result as Any | null;
  if (!r) return null;
  if (r.error) return String(r.error);
  switch (a.action_type) {
    case 'send_po':
      return `PO terkirim ke ${String(r.sent_to)} (webhook ${String(r.webhook_host)}, HTTP ${String(r.http_status)}).`;
    case 'apply_promo':
      return `Promo aktif: ${String(r.product)} jadi ${formatRupiah(n(r.discounted_price))}.`;
    case 'update_price':
      return `Harga ${String(r.product)} kini ${formatRupiah(n(r.new_price))}.`;
    case 'adjust_stock':
      return `Stok ${String(r.product)} kini ${formatNumber(n(r.new_stock))}.`;
  }
}
