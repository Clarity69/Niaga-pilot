import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from '../../components/icons';
import { Button } from '../../components/ui/Button';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { QtyInput } from '../../components/ui/QtyInput';
import { useToast } from '../../components/ui/toast-context';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../lib/api';
import { formatNumber, formatRupiah } from '../../lib/format';
import { newId } from '../../lib/id';
import type { Product, SpecialOrder } from '../../lib/types';

const digits = (v: string, max: number) => v.replace(/\D/g, '').slice(0, max);
const rupiah = (v: string) => (v === '' ? '' : formatNumber(Number(v)));

/** Catat atau ubah pesanan khusus. Isi dipilih per produk karena mengikuti budget pemesan. */
export function OrderFormModal({
  order,
  today,
  onClose,
  onSaved,
}: {
  order: SpecialOrder | null;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const products = useApi<{ data: Product[] }>('/api/products?status=active&kind=menu');
  const boxes0 = order?.box_count ?? null;
  const evenly = !!boxes0 && order!.items.every((i) => i.qty % boxes0 === 0);
  const [requestId] = useState(newId);
  const [form, setForm] = useState({
    customer: order?.customer_name ?? '',
    title: order?.title ?? 'Snack Box',
    date: order?.due_date ?? '',
    time: order?.due_time?.slice(0, 5) ?? '',
    boxes: boxes0 ? String(boxes0) : '',
    price: order ? String(Math.round(order.total_price)) : '',
    deposit: order ? String(Math.round(order.deposit)) : '',
    note: order?.note ?? '',
  });
  /** true: jumlah ditulis per box lalu dikalikan; false: jumlah ditulis totalnya. */
  const [perBox, setPerBox] = useState(order ? evenly : true);
  const [lines, setLines] = useState<{ id: string; qty: string }[]>(
    order?.items.map((i) => ({
      id: i.product_id,
      qty: String(evenly ? i.qty / boxes0! : i.qty),
    })) ?? [{ id: '', qty: '1' }],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Jawaban server tidak diterima: isi dikunci, karena server hanya mengenali kiriman ulang yang sama
  const [uncertain, setUncertain] = useState(false);

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const list = products.data?.data ?? [];
  /** Jumlah ikut dikonversi, supaya "3 per box × 50" tidak diam-diam menjadi 3 buah saja. */
  function togglePerBox(on: boolean) {
    const n = Number(form.boxes || 0);
    const fits = lines.every((l) => Number(l.qty) % n === 0);
    if (n > 0 && (!on || fits))
      setLines((ls) =>
        ls.map((l) =>
          l.qty ? { ...l, qty: String(on ? Number(l.qty) / n : Number(l.qty) * n) } : l,
        ),
      );
    setPerBox(on);
  }
  const boxes = Number(form.boxes || 0);
  const factor = perBox ? boxes : 1;
  const filled = lines.filter((l) => l.id && Number(l.qty) > 0);
  const pieces = filled.reduce((s, l) => s + Number(l.qty) * factor, 0);
  const normal = filled.reduce(
    (s, l) => s + Number(l.qty) * factor * (list.find((p) => p.id === l.id)?.sale_price ?? 0),
    0,
  );
  const price = Number(form.price || 0);
  const deposit = Number(form.deposit || 0);
  const ready =
    form.customer.trim() &&
    form.title.trim() &&
    form.date &&
    form.price !== '' &&
    filled.length === lines.length &&
    filled.length > 0 &&
    (!perBox || boxes > 0) &&
    deposit <= price;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    setError(null);
    try {
      await api(order ? `/api/orders/${order.id}` : '/api/orders', {
        method: order ? 'PUT' : 'POST',
        body: JSON.stringify({
          customer_name: form.customer,
          title: form.title,
          due_date: form.date,
          due_time: form.time || null,
          box_count: boxes || null,
          total_price: price,
          deposit,
          note: form.note.trim() || null,
          items: filled.map((l) => ({ product_id: l.id, qty: Number(l.qty) * factor })),
          ...(order ? {} : { client_request_id: requestId }),
        }),
      });
      toast.show(order ? 'Pesanan diperbarui.' : 'Pesanan dicatat dan ikut dihitung di rencana.');
      onSaved();
      onClose();
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      const unsure = !order && (status === 0 || status >= 500);
      setUncertain(unsure);
      setError(
        unsure
          ? 'Jawaban server tidak diterima, jadi pesanan ini mungkin sudah tersimpan. Tekan "Simpan lagi": pesanan yang sama tidak akan tercatat dua kali.'
          : (err as Error).message,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      size="lg"
      form
      onClose={onClose}
      title={order ? 'Ubah pesanan' : 'Catat pesanan'}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" form="order-form" loading={saving} disabled={!ready}>
            {uncertain ? 'Simpan lagi' : 'Simpan pesanan'}
          </Button>
        </>
      }
    >
      <form id="order-form" onSubmit={submit}>
        <fieldset disabled={saving || uncertain} className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama pemesan">
            <Input
              value={form.customer}
              onChange={(e) => set('customer', e.target.value)}
              maxLength={80}
              required
            />
          </Field>
          <Field label="Jenis pesanan">
            <Input
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
              maxLength={80}
              required
            />
          </Field>
          <Field label="Tanggal diambil">
            <Input
              type="date"
              min={today}
              value={form.date}
              onChange={(e) => set('date', e.target.value)}
              required
            />
          </Field>
          <Field label="Jam diambil (opsional)">
            <Input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} />
          </Field>

          <fieldset className="rounded-2xl border border-border p-4 sm:col-span-2">
            <legend className="px-1 text-sm font-semibold text-ink-900">Isi pesanan</legend>
            <div className="mb-3 flex flex-wrap items-end gap-x-6 gap-y-2">
              <label className="flex min-h-11 items-center gap-2 text-sm text-ink-900">
                <input
                  type="checkbox"
                  checked={perBox}
                  onChange={(e) => togglePerBox(e.target.checked)}
                  className="h-4 w-4 accent-primary-600"
                />
                Tulis jumlah per box
              </label>
              <label className="flex items-center gap-2 text-sm text-ink-900">
                Jumlah box{!perBox && ' (opsional)'}
                <QtyInput
                  value={form.boxes}
                  onChange={(v) => set('boxes', v.slice(0, 4))}
                  aria-label="Jumlah box"
                />
              </label>
            </div>
            <ul className="flex flex-col gap-2">
              {lines.map((l, k) => (
                <li key={k} className="flex items-center gap-2">
                  <Select
                    aria-label={`Produk ke-${k + 1}`}
                    value={l.id}
                    onChange={(e) =>
                      setLines((ls) =>
                        ls.map((x, i) => (i === k ? { ...x, id: e.target.value } : x)),
                      )
                    }
                    className="min-w-0 flex-1"
                  >
                    <option value="">Pilih produk</option>
                    {list
                      .filter((p) => p.id === l.id || !lines.some((x) => x.id === p.id))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </Select>
                  <QtyInput
                    value={l.qty}
                    onChange={(v) =>
                      setLines((ls) => ls.map((x, i) => (i === k ? { ...x, qty: v } : x)))
                    }
                    aria-label={perBox ? `Jumlah per box ke-${k + 1}` : `Jumlah ke-${k + 1}`}
                    className="!w-16"
                  />
                  <span className="hidden w-20 text-sm tabular-nums text-ink-500 sm:block">
                    {perBox && boxes > 0 ? `= ${formatNumber(Number(l.qty) * boxes)}` : 'buah'}
                  </span>
                  <button
                    type="button"
                    disabled={lines.length === 1}
                    onClick={() => setLines((ls) => ls.filter((_, i) => i !== k))}
                    aria-label={`Hapus baris ${k + 1}`}
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl text-ink-500 hover:bg-well disabled:opacity-40"
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                icon={<Plus size={16} aria-hidden />}
                onClick={() => setLines((ls) => [...ls, { id: '', qty: '1' }])}
              >
                Tambah isi
              </Button>
              {pieces > 0 && (
                <p className="text-sm tabular-nums text-ink-700">
                  {formatNumber(pieces)} buah, harga satuan {formatRupiah(normal)}
                  {boxes > 0 && ` (${formatRupiah(Math.round(normal / boxes))} per box)`}
                </p>
              )}
            </div>
          </fieldset>

          <Field
            label="Total harga (Rp)"
            hint={
              boxes > 0 && price > 0
                ? `${formatRupiah(Math.round(price / boxes))} per box`
                : 'Harga kesepakatan untuk seluruh pesanan'
            }
          >
            <Input
              inputMode="numeric"
              value={rupiah(form.price)}
              onChange={(e) => set('price', digits(e.target.value, 9))}
              className="text-right tabular-nums"
              required
            />
          </Field>
          <Field
            label="Uang muka diterima (Rp)"
            error={deposit > price ? 'Melebihi total harga.' : null}
            hint={
              price > 0 ? `Sisa bayar ${formatRupiah(Math.max(0, price - deposit))}` : undefined
            }
          >
            <Input
              inputMode="numeric"
              value={rupiah(form.deposit)}
              onChange={(e) => set('deposit', digits(e.target.value, 9))}
              className="text-right tabular-nums"
            />
          </Field>
          <Field label="Catatan (opsional)" className="sm:col-span-2">
            <Textarea
              value={form.note}
              onChange={(e) => set('note', e.target.value)}
              maxLength={500}
              placeholder="Mis. tidak pedas, kemasan putih, diantar"
            />
          </Field>
        </fieldset>
        {(error ?? products.error) && (
          <div className="mt-4">
            <ErrorBanner message={error ?? products.error} />
          </div>
        )}
      </form>
    </Modal>
  );
}
