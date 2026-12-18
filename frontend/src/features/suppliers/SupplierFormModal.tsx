import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Field, Input } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toast-context';
import { Term } from '../../components/ui/Term';
import { api } from '../../lib/api';
import type { Supplier } from '../../lib/types';

interface Props {
  open: boolean;
  supplier: Supplier | null;
  onClose: () => void;
  onSaved: () => void;
}

export function SupplierFormModal(props: Props) {
  return props.open ? <SupplierForm key={props.supplier?.id ?? 'new'} {...props} /> : null;
}

function SupplierForm({ supplier, onClose, onSaved }: Props) {
  const toast = useToast();
  const [f, setF] = useState({
    name: supplier?.name ?? '',
    contact: supplier?.contact ?? '',
    email: supplier?.email ?? '',
    webhook_url: supplier?.webhook_url ?? '',
    is_local: supplier?.is_local ?? true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set =
    (k: 'name' | 'contact' | 'email' | 'webhook_url') => (e: { target: { value: string } }) =>
      setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = JSON.stringify({
      ...f,
      contact: f.contact || null,
      email: f.email || null,
      webhook_url: f.webhook_url || null,
    });
    try {
      if (supplier) await api(`/api/suppliers/${supplier.id}`, { method: 'PATCH', body });
      else await api('/api/suppliers', { method: 'POST', body });
      toast.show(supplier ? 'Supplier diperbarui.' : 'Supplier ditambahkan.');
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
      title={
        supplier ? (
          <>
            Ubah <Term>supplier</Term>
          </>
        ) : (
          <>
            Tambah <Term>supplier</Term>
          </>
        )
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="supplier-form" loading={saving}>
            Simpan
          </Button>
        </>
      }
    >
      <form id="supplier-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Nama">
          <Input value={f.name} onChange={set('name')} required minLength={2} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kontak (HP)">
            <Input type="tel" value={f.contact} onChange={set('contact')} />
          </Field>
          <Field label="Email">
            <Input type="email" value={f.email} onChange={set('email')} />
          </Field>
        </div>
        <Field
          label={
            <>
              URL <Term>webhook</Term> penerima PO
            </>
          }
          hint={
            <>
              Opsional. Jika kosong, PO dikirim ke <Term>webhook</Term> bawaan sistem. Harus diawali
              https://
            </>
          }
        >
          <Input
            type="url"
            value={f.webhook_url}
            onChange={set('webhook_url')}
            placeholder="https://…"
          />
        </Field>
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-ink-900">
          <input
            type="checkbox"
            checked={f.is_local}
            onChange={(e) => setF((x) => ({ ...x, is_local: e.target.checked }))}
            className="h-5 w-5 accent-primary-600"
          />
          <span>
            <Term>Supplier</Term> lokal (Bontang dan sekitarnya)
          </span>
        </label>
        {error && <ErrorBanner message={error} />}
      </form>
    </Modal>
  );
}
