import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Field, Input, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { formatNumber } from '../../lib/format';
import type { MovementType, Product } from '../../lib/types';

interface Props {
  product: Product | null;
  isOwner: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const TYPES: { value: MovementType; label: string; desc: string }[] = [
  { value: 'in', label: 'Masuk', desc: 'Restok / hasil produksi' },
  { value: 'out', label: 'Keluar', desc: 'Rusak, dipakai sendiri, dll.' },
  { value: 'adjust', label: 'Koreksi', desc: 'Sesuaikan dengan hitung fisik' },
];

/** Catat mutasi stok. Koreksi (adjust) hanya untuk owner — ditegakkan juga di backend. */
export function StockMovementModal({ product, isOwner, onClose, onSaved }: Props) {
  return product ? (
    <MovementForm
      key={product.id}
      product={product}
      isOwner={isOwner}
      onClose={onClose}
      onSaved={onSaved}
    />
  ) : null;
}

function MovementForm({ product, isOwner, onClose, onSaved }: Props & { product: Product }) {
  const toast = useToast();
  const [type, setType] = useState<MovementType>('in');
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const n = Number(qty);
  const preview =
    qty === '' ? null : type === 'in' ? product.stock + n : type === 'out' ? product.stock - n : n;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await api<{ data: { stock: number } }>('/api/stock-movements', {
        method: 'POST',
        body: JSON.stringify({ product_id: product.id, type, qty: n, note: note || undefined }),
      });
      toast.show(`Stok ${product.name} sekarang ${formatNumber(res.data.stock)} ${product.unit}.`);
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Mutasi stok"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form="movement-form"
            loading={saving}
            disabled={qty === '' || (preview !== null && preview < 0)}
          >
            Simpan
          </Button>
        </>
      }
    >
      <form id="movement-form" onSubmit={submit} className="flex flex-col gap-4">
        <div className="rounded-xl bg-canvas px-4 py-3 text-sm">
          <p className="font-semibold text-ink-900">{product.name}</p>
          <p className="text-ink-500 tabular-nums">
            Stok saat ini: {formatNumber(product.stock)} {product.unit} · minimum{' '}
            {formatNumber(product.min_stock)}
          </p>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink-900">Jenis mutasi</legend>
          <div className="grid grid-cols-3 gap-2">
            {TYPES.map((t) => {
              const disabled = t.value === 'adjust' && !isOwner;
              return (
                <label
                  key={t.value}
                  className={`flex cursor-pointer flex-col rounded-xl border px-3 py-2 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-600 ${
                    type === t.value ? 'border-primary-600 bg-primary-50' : 'border-border'
                  } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
                  title={disabled ? 'Hanya pemilik usaha yang dapat mengoreksi stok' : undefined}
                >
                  <input
                    type="radio"
                    name="type"
                    value={t.value}
                    checked={type === t.value}
                    disabled={disabled}
                    onChange={() => setType(t.value)}
                    className="sr-only"
                  />
                  <span className="font-semibold text-ink-900">{t.label}</span>
                  <span className="text-xs text-ink-500">{t.desc}</span>
                </label>
              );
            })}
          </div>
          {!isOwner && (
            <p className="mt-1 text-xs text-ink-500">
              Koreksi stok hanya dapat dilakukan oleh pemilik usaha.
            </p>
          )}
        </fieldset>
        <Field
          label={
            type === 'adjust'
              ? `Stok hasil hitung fisik (${product.unit})`
              : `Jumlah (${product.unit})`
          }
          hint={
            preview !== null
              ? `Stok setelah disimpan: ${formatNumber(preview)} ${product.unit}`
              : undefined
          }
          error={
            preview !== null && preview < 0
              ? `Stok tidak cukup (sisa ${formatNumber(product.stock)}).`
              : null
          }
        >
          <Input
            type="number"
            inputMode="numeric"
            min={type === 'adjust' ? 0 : 1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            required
            className="tabular-nums"
          />
        </Field>
        <Field label={type === 'adjust' ? 'Alasan koreksi (wajib)' : 'Catatan (opsional)'}>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            required={type === 'adjust'}
            maxLength={200}
            placeholder={
              type === 'adjust'
                ? 'Contoh: hasil stok opname akhir pekan'
                : 'Contoh: kiriman dari supplier'
            }
          />
        </Field>
        {error && <ErrorBanner message={error} />}
      </form>
    </Modal>
  );
}
