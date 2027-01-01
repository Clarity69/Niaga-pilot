import { Minus, Plus, Trash2 } from '../../components/icons';
import { Button } from '../../components/ui/Button';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Field, Input, Select } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { formatNumber, formatRupiah } from '../../lib/format';
import { PAYMENT_LABEL } from '../../lib/labels';
import type { Channel, PaymentMethod, Product } from '../../lib/types';
import { useState } from 'react';
import { cashOptions, summarize } from './summarize';
import type { Cart } from './useCart';

const METHODS: PaymentMethod[] = ['cash', 'qris', 'transfer'];

/** Baris order yang produknya masih dijual, lengkap dengan data produknya. */
export interface OrderLine {
  product_id: string;
  qty: number;
  product: Product;
}

/** Isi order dan pembayaran. Dipakai di samping (laptop) dan di dalam dialog (ponsel). */
export function OrderPanel({
  cart,
  lines,
  gone,
  saving,
  error,
  patch,
  setQty,
  onReset,
  onSave,
}: {
  cart: Cart;
  lines: OrderLine[];
  /** Jumlah produk di order yang sudah tidak dijual. */
  gone: number;
  saving: boolean;
  error: string | null;
  patch: (p: Partial<Cart>) => void;
  setQty: (productId: string, change: (qty: number) => number) => void;
  onReset: () => void;
  onSave: () => void;
}) {
  const { total, pieces, cash, short } = summarize(cart, lines);
  const locked = cart.uncertain || saving;
  const [releasing, setReleasing] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      {lines.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-500">Sentuh produk untuk mulai order.</p>
      ) : (
        <ul className="divide-y divide-border">
          {lines.map((l) => (
            <li key={l.product_id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink-900">{l.product.name}</p>
                <p className="text-xs text-ink-500 tabular-nums">
                  {formatRupiah(l.product.sale_price * l.qty)}
                </p>
              </div>
              <div className="flex items-center rounded-xl border border-border">
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => setQty(l.product_id, (n) => n - 1)}
                  aria-label={`Kurangi ${l.product.name}`}
                  className="flex size-11 items-center justify-center rounded-l-xl text-ink-700 hover:bg-well disabled:opacity-40"
                >
                  {l.qty === 1 ? <Trash2 size={16} aria-hidden /> : <Minus size={16} aria-hidden />}
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label={`Jumlah ${l.product.name}`}
                  value={l.qty}
                  disabled={locked}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(/\D/g, '').slice(0, 4));
                    if (n > 0) setQty(l.product_id, () => n);
                  }}
                  className="h-11 w-11 bg-transparent text-center text-sm font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                />
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => setQty(l.product_id, (n) => n + 1)}
                  aria-label={`Tambah ${l.product.name}`}
                  className="flex size-11 items-center justify-center rounded-r-xl text-ink-700 hover:bg-well disabled:opacity-40"
                >
                  <Plus size={16} aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {gone > 0 && (
        <Notice tone="warning">
          {gone} produk di order ini sudah tidak dijual dan tidak ikut dihitung.
        </Notice>
      )}

      <div className="flex items-baseline justify-between border-t border-border pt-3">
        <span className="text-sm text-ink-500">Total ({formatNumber(pieces)} barang)</span>
        <span className="text-2xl font-bold tabular-nums text-ink-900">{formatRupiah(total)}</span>
      </div>

      <fieldset disabled={locked}>
        <legend className="mb-1.5 text-sm font-medium text-ink-900">Pembayaran</legend>
        <div className="grid grid-cols-3 gap-2">
          {METHODS.map((m) => (
            <label
              key={m}
              className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-600 ${
                cart.payment === m
                  ? 'border-primary-600 bg-primary-50 text-primary-700'
                  : 'border-border text-ink-700'
              }`}
            >
              <input
                type="radio"
                name="payment"
                checked={cart.payment === m}
                onChange={() => patch({ payment: m })}
                className="sr-only"
              />
              {PAYMENT_LABEL[m]}
            </label>
          ))}
        </div>
      </fieldset>

      {cart.payment === 'cash' && (
        <div>
          <Field
            label="Uang diterima (boleh dikosongkan)"
            error={short ? `Kurang ${formatRupiah(total - cash!)}` : null}
          >
            <Input
              type="text"
              inputMode="numeric"
              disabled={locked}
              value={cart.cash === '' ? '' : formatNumber(Number(cart.cash))}
              onChange={(e) => patch({ cash: e.target.value.replace(/\D/g, '').slice(0, 9) })}
              className="text-right text-base font-semibold tabular-nums"
            />
          </Field>
          <div className="mt-2 flex flex-wrap gap-2">
            {[total, ...cashOptions(total)].map((b, i) => (
              <button
                key={`${i}-${b}`}
                type="button"
                disabled={locked || total === 0}
                onClick={() => patch({ cash: String(b) })}
                className="min-h-11 rounded-xl bg-well px-3 text-sm font-medium tabular-nums text-ink-700 hover:bg-primary-100 disabled:opacity-50"
              >
                {i === 0 ? 'Uang pas' : formatRupiah(b)}
              </button>
            ))}
          </div>
          {cash !== null && !short && total > 0 && (
            <p className="mt-3 flex justify-between rounded-xl bg-primary-50 px-3 py-2 font-semibold text-primary-700">
              <span>Kembalian</span>
              <span className="tabular-nums">{formatRupiah(cash - total)}</span>
            </p>
          )}
        </div>
      )}

      <details className="text-sm">
        <summary className="min-h-9 cursor-pointer py-1.5 font-medium text-ink-700">
          Saluran dan nama pemesan
          {cart.customer && <span className="text-ink-500">: {cart.customer}</span>}
        </summary>
        <div className="mt-2 flex flex-col gap-3">
          <Field label="Saluran">
            <Select
              value={cart.channel}
              disabled={locked}
              onChange={(e) => patch({ channel: e.target.value as Channel })}
            >
              <option value="offline">Toko (langsung)</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="online">Online</option>
            </Select>
          </Field>
          <Field label="Nama pemesan (opsional)">
            <Input
              value={cart.customer}
              disabled={locked}
              maxLength={80}
              onChange={(e) => patch({ customer: e.target.value })}
            />
          </Field>
        </div>
      </details>

      {error && <ErrorBanner message={error} />}
      {cart.uncertain && !error && (
        <Notice tone="warning">
          Order ini pernah dikirim tetapi jawabannya tidak diterima. Tekan “Simpan lagi” untuk
          memastikan.
        </Notice>
      )}
      {/* Jalan keluar bila server terus gagal: kasir tidak boleh terkunci pada satu order */}
      {cart.uncertain && !saving && (
        <div className="text-sm text-ink-700">
          {releasing ? (
            <>
              <p>
                Periksa dulu menu Penjualan. Bila order ini sudah ada di sana, jangan dicatat lagi.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="ghost" onClick={() => setReleasing(false)}>
                  Tidak jadi
                </Button>
                <Button
                  variant="danger-outline"
                  onClick={() => {
                    setReleasing(false);
                    onReset();
                  }}
                >
                  Mulai order baru
                </Button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setReleasing(true)}
              className="min-h-11 font-semibold underline underline-offset-2"
            >
              Tetap gagal? Lepas order ini
            </button>
          )}
        </div>
      )}
      <div className="flex gap-2">
        {cart.lines.length > 0 && !cart.uncertain && (
          <Button variant="ghost" disabled={saving} onClick={onReset}>
            Kosongkan
          </Button>
        )}
        <Button
          className="flex-1 !min-h-12 text-base"
          loading={saving}
          disabled={lines.length === 0 || !cart.payment || short}
          onClick={() => onSave()}
        >
          {cart.uncertain ? 'Simpan lagi' : cart.payment ? 'Simpan order' : 'Pilih pembayaran'}
        </Button>
      </div>
    </div>
  );
}
