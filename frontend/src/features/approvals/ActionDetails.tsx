import { formatNumber, formatRupiah } from '../../lib/format';
import type { PendingAction } from '../../lib/types';
import { Term } from '../../components/ui/Term';

type Any = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);

/** Judul ringkas kartu, mis. "Kirim PO ke Dapur Mitra Arem-Arem Bontang (supplier lokal)". */
export function ActionTitle({ action: a }: { action: PendingAction }) {
  const p = a.payload as Any;
  switch (a.action_type) {
    case 'send_po': {
      const s = p.supplier as Any;
      return (
        <>
          Kirim PO ke {String(s?.name)} (<Term>supplier</Term>{' '}
          {s?.is_local ? 'lokal' : 'luar daerah'})
        </>
      );
    }
    case 'apply_promo':
      return (
        <>
          Diskon {formatNumber(n(p.discount_pct))}% untuk {String((p.product as Any)?.name)}
        </>
      );
    case 'update_price':
      return <>Ubah harga {String(p.name)}</>;
    case 'adjust_stock':
      return <>Koreksi stok {String(p.name)}</>;
  }
}

/** Isi aksi dengan angka yang dihitung server (bukan angka dari LLM). */
export function ActionDetails({ action }: { action: PendingAction }) {
  const p = action.payload as Any;
  if (action.action_type === 'send_po') {
    const items = (p.items as Any[]) ?? [];
    return (
      <div className="text-sm">
        <ul className="divide-y divide-border rounded-xl border border-border">
          {items.map((i) => (
            <li
              key={String(i.product_id)}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <span className="text-ink-900">{String(i.name)}</span>
              <span className="tabular-nums text-ink-500">
                {formatNumber(n(i.qty))} {String(i.unit ?? '')} × {formatRupiah(n(i.unit_cost))}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex justify-between font-semibold text-ink-900">
          <span>Total</span>
          <span className="tabular-nums">{formatRupiah(n(p.total))}</span>
        </p>
      </div>
    );
  }
  if (action.action_type === 'apply_promo') {
    const prod = p.product as Any;
    return (
      <p className="text-sm text-ink-900">
        Harga <span className="tabular-nums">{formatRupiah(n(prod?.price))}</span> →{' '}
        <strong className="tabular-nums">{formatRupiah(n(p.discounted_price))}</strong> selama{' '}
        {formatNumber(n(p.days))} hari
        <span className="block text-xs text-ink-500 tabular-nums">
          Modal {formatRupiah(n(prod?.cost))} per unit
        </span>
      </p>
    );
  }
  if (action.action_type === 'update_price') {
    const change = n(p.change_pct);
    return (
      <p className="text-sm text-ink-900">
        <span className="tabular-nums">{formatRupiah(n(p.old_price))}</span> →{' '}
        <strong className="tabular-nums">{formatRupiah(n(p.new_price))}</strong>{' '}
        <span className="tabular-nums text-ink-500">
          ({change > 0 ? '+' : ''}
          {formatNumber(change)}%)
        </span>
        <span className="block text-xs text-ink-500 tabular-nums">
          Modal {formatRupiah(n(p.cost))} · margin baru {formatNumber(n(p.new_margin_pct))}%
        </span>
      </p>
    );
  }
  const delta = n(p.delta);
  return (
    <p className="text-sm text-ink-900 tabular-nums">
      Stok tercatat {formatNumber(n(p.current_stock))} →{' '}
      <strong>{formatNumber(n(p.new_stock))}</strong> {String(p.unit ?? '')}{' '}
      <span className="text-ink-500">
        ({delta > 0 ? '+' : ''}
        {formatNumber(delta)})
      </span>
    </p>
  );
}
