import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Field, Input } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import type { Customer } from '../../lib/types';

interface Props {
  open: boolean;
  customer: Customer | null;
  onClose: () => void;
  onSaved: () => void;
}

export function CustomerFormModal(props: Props) {
  return props.open ? <CustomerForm key={props.customer?.id ?? 'new'} {...props} /> : null;
}

function CustomerForm({ customer, onClose, onSaved }: Props) {
  const toast = useToast();
  const [name, setName] = useState(customer?.name ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [area, setArea] = useState(customer?.area ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = JSON.stringify({ name, phone: phone || null, area: area || null });
    try {
      if (customer) await api(`/api/customers/${customer.id}`, { method: 'PATCH', body });
      else await api('/api/customers', { method: 'POST', body });
      toast.show(customer ? 'Data pelanggan diperbarui.' : 'Pelanggan ditambahkan.');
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
      title={customer ? 'Ubah pelanggan' : 'Tambah pelanggan'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="customer-form" loading={saving}>
            Simpan
          </Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Nama">
          <Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
        </Field>
        <Field label="Nomor HP">
          <Input
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="08xx"
          />
        </Field>
        <Field label="Area / kelurahan" hint="Dipakai untuk peta sebaran pelanggan.">
          <Input
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="Contoh: Bontang Baru"
          />
        </Field>
        {error && <ErrorBanner message={error} />}
      </form>
    </Modal>
  );
}
