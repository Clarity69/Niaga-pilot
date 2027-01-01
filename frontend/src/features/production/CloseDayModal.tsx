import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Field, Input } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { Notice } from '../../components/ui/Notice';
import { QtyInput } from '../../components/ui/QtyInput';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { formatFullDay, formatNumber } from '../../lib/format';
import type { ProductionToday } from '../../lib/types';

/** Tutup hari: hitung fisik sisa setiap produk. Selisih terhadap catatan ditampilkan, bukan disembunyikan. */
export function CloseDayModal({
  date,
  products,
  openOrders,
  onClose,
  onSaved,
}: {
  date: string;
  products: ProductionToday['products'];
  /** Jumlah buah pada pesanan hari ini yang belum diserahkan. */
  openOrders: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [rows, setRows] = useState<Record<string, { kept: string; wasted: string }>>({});
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const get = (id: string) => rows[id] ?? { kept: '', wasted: '' };
  const set = (id: string, p: Partial<{ kept: string; wasted: string }>) =>
    setRows((r) => ({ ...r, [id]: { ...(r[id] ?? { kept: '', wasted: '' }), ...p } }));

  // Satu kolom kosong di baris yang sudah diisi berarti 0; baris yang kosong seluruhnya belum dihitung.
  const missing = products.filter((p) => get(p.id).kept === '' && get(p.id).wasted === '');

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const { data } = await api<{ data: { differences: { name: string; qty: number }[] } }>(
        '/api/production/closings',
        {
          method: 'POST',
          body: JSON.stringify({
            date,
            note: note.trim() || undefined,
            items: products.map((p) => ({
              product_id: p.id,
              kept: Number(get(p.id).kept || 0),
              wasted: Number(get(p.id).wasted || 0),
            })),
          }),
        },
      );
      toast.show(
        data.differences.length
          ? `Hari ditutup. ${data.differences.length} produk punya selisih dengan catatan.`
          : 'Hari ditutup. Semua hitungan cocok dengan catatan.',
      );
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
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
      title={`Tutup hari, ${formatFullDay(date)}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Nanti dulu
          </Button>
          <Button loading={saving} disabled={missing.length > 0} onClick={() => void save()}>
            {missing.length ? `${missing.length} produk belum diisi` : 'Tutup hari'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-700">
          Hitung yang ada di etalase. <strong>Masih bagus</strong> = bisa dijual besok.{' '}
          <strong>Dibuang</strong> = tidak layak jual. Isi 0 bila habis. Selisih dengan catatan
          tampil setelah diisi.
        </p>
        {openOrders > 0 && (
          <Notice tone="warning">
            Masih ada {formatNumber(openOrders)} buah untuk pesanan hari ini yang belum ditandai
            diserahkan. Selesaikan dulu di menu Pesanan agar tidak menjadi selisih.
          </Notice>
        )}
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-ink-500">
              <th scope="col" className="py-2 font-medium">
                Produk
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Masih bagus
              </th>
              <th scope="col" className="py-2 pl-2 text-right font-medium">
                Dibuang
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {products.map((p) => {
              const r = get(p.id);
              const filled = r.kept !== '' || r.wasted !== '';
              const diff = Number(r.kept || 0) + Number(r.wasted || 0) - p.stock;
              return (
                <tr key={p.id}>
                  <td className="py-2 pr-2">
                    <span className="block font-medium text-ink-900">{p.name}</span>
                    {/* Angka catatan baru tampil setelah diisi, supaya yang ditulis hasil hitungan, bukan salinan */}
                    {filled && (
                      <span
                        className={`block text-xs tabular-nums ${diff ? 'font-semibold text-accent-700' : 'text-ink-500'}`}
                      >
                        {diff
                          ? `catatan ${formatNumber(p.stock)}, selisih ${diff > 0 ? '+' : '−'}${formatNumber(Math.abs(diff))}`
                          : 'cocok dengan catatan'}
                      </span>
                    )}
                  </td>
                  <td className="py-2 text-right">
                    <QtyInput
                      value={r.kept}
                      onChange={(v) => set(p.id, { kept: v })}
                      aria-label={`${p.name} masih bagus`}
                      className="!w-16 sm:!w-20"
                    />
                  </td>
                  <td className="py-2 pl-2 text-right">
                    <QtyInput
                      value={r.wasted}
                      onChange={(v) => set(p.id, { wasted: v })}
                      aria-label={`${p.name} dibuang`}
                      className="!w-16 sm:!w-20"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <Field label="Catatan (opsional)" hint="Mis. hujan seharian, atau 3 buah untuk tester.">
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </Field>
        {error && <ErrorBanner message={error} />}
      </div>
    </Modal>
  );
}
