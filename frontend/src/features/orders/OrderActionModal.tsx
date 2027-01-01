import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Field, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { PAYMENT_LABEL } from '../../lib/labels';
import type { PaymentMethod, SpecialOrder } from '../../lib/types';

/** Serahkan pesanan (catat pelunasan) atau batalkan dengan alasan. */
export function OrderActionModal({
  order,
  kind,
  onClose,
  onDone,
}: {
  order: SpecialOrder;
  kind: 'complete' | 'cancel';
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rest = order.total_price - order.deposit;
  const complete = kind === 'complete';

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      const res = await api<{ data: { stock_warning?: boolean } }>(
        `/api/orders/${order.id}/${kind}`,
        {
          method: 'POST',
          body: JSON.stringify(complete ? { payment_method: method } : { reason: reason.trim() }),
        },
      );
      toast.show(
        !complete
          ? 'Pesanan dibatalkan.'
          : res.data.stock_warning
            ? 'Pesanan diserahkan. Stok tercatat kurang, periksa catatan jumlah jadi.'
            : 'Pesanan diserahkan dan masuk penjualan hari ini.',
      );
      onDone();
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
      onClose={onClose}
      title={complete ? 'Serahkan pesanan' : 'Batalkan pesanan'}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Kembali
          </Button>
          <Button
            variant={complete ? 'primary' : 'danger-outline'}
            loading={saving}
            disabled={complete ? !method : reason.trim().length < 5}
            onClick={() => void submit()}
          >
            {complete ? 'Sudah diserahkan & lunas' : 'Batalkan pesanan'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <p className="text-ink-900">
          <strong>{order.title}</strong> untuk {order.customer_name}
        </p>
        {complete ? (
          <>
            <dl className="rounded-xl bg-canvas px-4 py-3 tabular-nums">
              {[
                ['Total', order.total_price],
                ['Uang muka', order.deposit],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between text-ink-700">
                  <dt>{k}</dt>
                  <dd>{formatRupiah(Number(v))}</dd>
                </div>
              ))}
              <div className="mt-1 flex justify-between text-lg font-bold text-ink-900">
                <dt>Ditagih sekarang</dt>
                <dd>{formatRupiah(rest)}</dd>
              </div>
            </dl>
            <fieldset>
              <legend className="mb-1.5 font-medium text-ink-900">
                {rest > 0 ? 'Pelunasan dengan' : 'Uang muka dibayar dengan'}
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {(['cash', 'qris', 'transfer'] as const).map((m) => (
                  <label
                    key={m}
                    className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-600 ${method === m ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-border text-ink-700'}`}
                  >
                    <input
                      type="radio"
                      name="order-payment"
                      className="sr-only"
                      checked={method === m}
                      onChange={() => setMethod(m)}
                    />
                    {PAYMENT_LABEL[m]}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        ) : (
          <>
            <Field label="Alasan pembatalan" hint="Minimal 5 karakter. Tercatat di log aktivitas.">
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={300}
              />
            </Field>
            {order.deposit > 0 && (
              <p className="text-ink-700">
                Uang muka {formatRupiah(order.deposit)} sudah diterima. Pengembaliannya perlu diurus
                di luar aplikasi.
              </p>
            )}
          </>
        )}
        {error && <ErrorBanner message={error} />}
      </div>
    </Modal>
  );
}
