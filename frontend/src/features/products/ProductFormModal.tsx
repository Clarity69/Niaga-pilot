import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Field, Input, Select } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toast-context';
import { Term } from '../../components/ui/Term';
import { env } from '../../lib/env';
import { api } from '../../lib/api';
import type { Product, Supplier } from '../../lib/types';

interface Props {
  open: boolean;
  product: Product | null; // null = tambah baru
  categories: string[];
  suppliers: Supplier[];
  onClose: () => void;
  onSaved: () => void;
}

/** Form tambah/ubah produk (hanya owner). Stok tidak diubah di sini — pakai mutasi stok. */
export function ProductFormModal(props: Props) {
  // key: form di-reset setiap kali produk yang diedit berganti
  return props.open ? <ProductForm key={props.product?.id ?? 'new'} {...props} /> : null;
}

function ProductForm({ product, categories, suppliers, onClose, onSaved }: Props) {
  const toast = useToast();
  const [form, setForm] = useState({
    sku: product?.sku ?? '',
    name: product?.name ?? '',
    category: product?.category ?? categories[0] ?? '',
    price: product ? String(product.price) : '',
    cost: product ? String(product.cost) : '',
    min_stock: product ? String(product.min_stock) : '5',
    unit: product?.unit ?? 'pcs',
    supplier_id: product?.supplier_id ?? '',
  });
  const [kind, setKind] = useState<'made' | 'bought' | 'raw'>(
    product?.is_raw_material ? 'raw' : product?.is_produced || !product ? 'made' : 'bought',
  );
  const raw = kind === 'raw';
  const made = kind === 'made';
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const price = Number(form.price);
  const cost = Number(form.cost);
  const margin = price > 0 && form.cost !== '' ? Math.round(((price - cost) / price) * 100) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = {
      sku: form.sku,
      name: form.name,
      category: form.category,
      // Bahan baku tidak dijual: harga jual 0
      price: raw ? 0 : price,
      cost,
      min_stock: made ? 0 : Number(form.min_stock),
      unit: form.unit,
      supplier_id: form.supplier_id || null,
      is_raw_material: raw,
      is_produced: made,
    };
    try {
      if (product)
        await api(`/api/products/${product.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      else await api('/api/products', { method: 'POST', body: JSON.stringify(body) });
      toast.show(
        product
          ? 'Produk diperbarui.'
          : made
            ? 'Produk ditambahkan. Catat jumlah jadinya di menu Produksi.'
            : 'Produk ditambahkan. Isi stok awal lewat "Mutasi stok".',
      );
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
      form
      onClose={onClose}
      title={product ? 'Ubah produk' : 'Tambah produk'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="product-form" loading={saving}>
            Simpan
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama produk" className="sm:col-span-2">
          <Input value={form.name} onChange={set('name')} required minLength={2} />
        </Field>
        <Field
          label="Jenis"
          className="sm:col-span-2"
          hint={
            made
              ? 'Ikut dihitung di rencana produksi. Stoknya dari jumlah jadi dan tutup hari.'
              : raw
                ? 'Dipantau stoknya, tetapi tidak dijual.'
                : 'Stoknya dicatat lewat mutasi stok.'
          }
        >
          <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="made">Dibuat sendiri setiap hari (arem-arem, kue)</option>
            <option value="bought">Dijual, tidak ikut rencana produksi (minuman)</option>
            <option value="raw">Bahan baku (tidak dijual)</option>
          </Select>
        </Field>
        <Field
          label={
            <>
              Kode (<Term>SKU</Term>)
            </>
          }
        >
          <Input value={form.sku} onChange={set('sku')} required className="font-mono" />
        </Field>
        <Field label="Kategori" hint="Pilih atau ketik kategori baru">
          <Input
            value={form.category}
            onChange={set('category')}
            list="product-categories"
            required
          />
          <datalist id="product-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        {!raw && (
          <Field label="Harga jual (Rp)">
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              step={100}
              value={form.price}
              onChange={set('price')}
              required
              className="tabular-nums"
            />
          </Field>
        )}
        <Field
          label={raw ? 'Harga beli per satuan (Rp)' : 'Harga modal (Rp)'}
          hint={!raw && margin !== null ? `Margin ${margin}%` : undefined}
        >
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            step={100}
            value={form.cost}
            onChange={set('cost')}
            required
            className="tabular-nums"
          />
        </Field>
        {!made && (
          <Field label="Stok minimum" hint="Di bawah angka ini stok dianggap kritis">
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              value={form.min_stock}
              onChange={set('min_stock')}
              required
              className="tabular-nums"
            />
          </Field>
        )}
        <Field label="Satuan">
          <Input
            value={form.unit}
            onChange={set('unit')}
            required
            placeholder="pcs, kotak, bungkus…"
          />
        </Field>
        {env.legacy && (
          <Field
            label={
              <>
                <Term>Supplier</Term> utama
              </>
            }
            className="sm:col-span-2"
          >
            <Select value={form.supplier_id} onChange={set('supplier_id')}>
              <option value="">Tidak ada</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.is_local ? ' (lokal)' : ''}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {error && (
          <div className="sm:col-span-2">
            <ErrorBanner message={error} />
          </div>
        )}
      </form>
    </Modal>
  );
}
