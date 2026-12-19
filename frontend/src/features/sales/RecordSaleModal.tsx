import { Minus, Plus, Trash2 } from '../../components/icons';
import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Field, Input, Select } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toast-context';
import { useApi, useDebounced } from '../../hooks/useApi';
import { api } from '../../lib/api';
import { formatNumber, formatRupiah } from '../../lib/format';
import { CHANNEL_LABEL } from '../../lib/labels';
import type { Channel, Customer, Paged, Product } from '../../lib/types';

interface Line {
  product_id: string;
  qty: number;
}

/**
 * Catat penjualan cepat (DESIGN.md §4). Total di layar adalah perkiraan; harga final
 * (termasuk promo aktif) dan pengurangan stok dihitung atomik oleh server.
 */
export function RecordSaleModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  return open ? <SaleForm onClose={onClose} onSaved={onSaved} /> : null;
}

function SaleForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const products = useApi<{ data: Product[] }>('/api/products?status=active&kind=menu');
  const [channel, setChannel] = useState<Channel>('offline');
  const [lines, setLines] = useState<Line[]>([]);
  const [pick, setPick] = useState('');
  const [customerQ, setCustomerQ] = useState('');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dq = useDebounced(customerQ.trim());
  const customers = useApi<Paged<Customer>>(
    dq.length >= 2 && !customer ? `/api/customers?q=${encodeURIComponent(dq)}&page_size=6` : null,
  );

  const byId = useMemo(
    () => new Map((products.data?.data ?? []).map((p) => [p.id, p])),
    [products.data],
  );
  const available = (products.data?.data ?? []).filter(
    (p) => p.stock > 0 && !lines.some((l) => l.product_id === p.id),
  );
  const total = lines.reduce((sum, l) => sum + (byId.get(l.product_id)?.price ?? 0) * l.qty, 0);

  function addLine(id: string) {
    if (!id) return;
    setLines((ls) => [...ls, { product_id: id, qty: 1 }]);
    setPick('');
  }
  const setQty = (id: string, qty: number) =>
    setLines((ls) =>
      ls.map((l) =>
        l.product_id === id
          ? { ...l, qty: Math.max(1, Math.min(qty, byId.get(id)?.stock ?? qty)) }
          : l,
      ),
    );
  const removeLine = (id: string) => setLines((ls) => ls.filter((l) => l.product_id !== id));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (channel !== 'offline' && !customer) {
      setError('Pesanan WhatsApp/online wajib memilih pelanggan.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api<{ data: { total: number } }>('/api/sales', {
        method: 'POST',
        body: JSON.stringify({ channel, customer_id: customer?.id ?? null, items: lines }),
      });
      toast.show(
        `Penjualan ${formatRupiah(Number(res.data.total))} tercatat. Stok sudah diperbarui.`,
      );
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      products.reload(); // stok mungkin berubah (dibeli kasir lain)
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Catat penjualan"
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="sale-form" loading={saving} disabled={lines.length === 0}>
            Simpan penjualan · {formatRupiah(total)}
          </Button>
        </>
      }
    >
      <form id="sale-form" onSubmit={submit} className="flex flex-col gap-5">
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink-900">Saluran penjualan</legend>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => (
              <label
                key={c}
                className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-3 text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-600 ${
                  channel === c
                    ? 'border-primary-600 bg-primary-50 text-primary-700'
                    : 'border-border text-ink-900'
                }`}
              >
                <input
                  type="radio"
                  name="channel"
                  value={c}
                  checked={channel === c}
                  onChange={() => setChannel(c)}
                  className="sr-only"
                />
                {CHANNEL_LABEL[c]}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="relative">
          <Field label={`Pelanggan ${channel === 'offline' ? '(opsional)' : '(wajib)'}`}>
            {customer ? (
              <div className="flex min-h-11 items-center justify-between rounded-xl border border-primary-600 bg-primary-50 px-3 text-sm">
                <span>
                  <span className="font-semibold">{customer.name}</span>
                  {customer.area && <span className="text-ink-500"> · {customer.area}</span>}
                </span>
                <button
                  type="button"
                  className="font-semibold text-primary-700 underline"
                  onClick={() => setCustomer(null)}
                >
                  Ganti
                </button>
              </div>
            ) : (
              <Input
                value={customerQ}
                onChange={(e) => setCustomerQ(e.target.value)}
                placeholder="Ketik nama, nomor HP, atau area…"
                autoComplete="off"
              />
            )}
          </Field>
          {!customer && customers.data && dq.length >= 2 && (
            <ul
              className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
              role="listbox"
            >
              {customers.data.data.length === 0 && (
                <li className="px-3 py-2 text-sm text-ink-500">Pelanggan tidak ditemukan.</li>
              )}
              {customers.data.data.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center justify-between px-3 text-left text-sm hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none"
                    onClick={() => {
                      setCustomer(c);
                      setCustomerQ('');
                    }}
                  >
                    <span className="font-medium">{c.name}</span>
                    <span className="text-xs text-ink-500">{c.area}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <Field
            label="Tambah produk"
            hint={
              products.loading ? 'Memuat produk…' : 'Produk dengan stok habis tidak ditampilkan.'
            }
          >
            <Select
              value={pick}
              onChange={(e) => addLine(e.target.value)}
              disabled={products.loading}
            >
              <option value="">Pilih produk</option>
              {available.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {formatRupiah(p.price)} · stok {formatNumber(p.stock)}
                </option>
              ))}
            </Select>
          </Field>
          {products.error && <ErrorBanner message={products.error} onRetry={products.reload} />}

          {lines.length > 0 && (
            <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
              {lines.map((l) => {
                const p = byId.get(l.product_id);
                if (!p) return null;
                return (
                  <li
                    key={l.product_id}
                    className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink-900">{p.name}</p>
                      <p className="text-xs text-ink-500 tabular-nums">
                        {formatRupiah(p.price)} / {p.unit} · stok {formatNumber(p.stock)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border"
                        onClick={() => setQty(l.product_id, l.qty - 1)}
                        aria-label={`Kurangi ${p.name}`}
                      >
                        <Minus size={16} aria-hidden />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={p.stock}
                        value={l.qty}
                        onChange={(e) => setQty(l.product_id, Number(e.target.value) || 1)}
                        aria-label={`Jumlah ${p.name}`}
                        className="min-h-11 w-16 rounded-xl border border-border text-center tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                      />
                      <button
                        type="button"
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border disabled:opacity-40"
                        onClick={() => setQty(l.product_id, l.qty + 1)}
                        disabled={l.qty >= p.stock}
                        aria-label={`Tambah ${p.name}`}
                      >
                        <Plus size={16} aria-hidden />
                      </button>
                    </div>
                    <span className="w-28 text-right font-semibold tabular-nums">
                      {formatRupiah(p.price * l.qty)}
                    </span>
                    <button
                      type="button"
                      className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-ink-500 hover:text-danger-600"
                      onClick={() => removeLine(l.product_id)}
                      aria-label={`Hapus ${p.name}`}
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3">
          <span className="text-sm text-ink-500">
            Perkiraan total (promo aktif dihitung otomatis saat disimpan)
          </span>
          <span className="text-xl font-bold tabular-nums text-ink-900">{formatRupiah(total)}</span>
        </div>
        {error && <ErrorBanner message={error} />}
      </form>
    </Modal>
  );
}
