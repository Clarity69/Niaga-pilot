import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Field, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toast-context';
import { useApi } from '../../hooks/useApi';
import { api } from '../../lib/api';
import { formatDateTime, formatNumber, formatRupiah } from '../../lib/format';
import { CHANNEL_LABEL, PAYMENT_LABEL } from '../../lib/labels';
import type { SaleDetail } from '../../lib/types';

export function SaleDetailModal({
  saleId,
  onClose,
  onVoided,
}: {
  saleId: string | null;
  onClose: () => void;
  onVoided: () => void;
}) {
  const { data, error, loading, reload } = useApi<{ data: SaleDetail }>(
    saleId ? `/api/sales/${saleId}` : null,
  );
  const sale = data?.data.id === saleId ? data.data : undefined;
  return (
    <Modal open={!!saleId} onClose={onClose} title="Detail order">
      {loading && !sale && <TableSkeleton rows={4} />}
      {error && <ErrorBanner message={error} onRetry={reload} />}
      {sale && (
        <div className="flex flex-col gap-4 text-sm">
          {sale.voided_at && (
            <p className="rounded-xl bg-danger-600/10 px-3 py-2 text-danger-600">
              Dibatalkan {formatDateTime(sale.voided_at)}. Alasan: {sale.void_reason}
            </p>
          )}
          <dl className="grid grid-cols-2 gap-3">
            {[
              ['Waktu', formatDateTime(sale.created_at)],
              ['Kasir', sale.cashier_name ?? 'Tidak diketahui'],
              ['Saluran', CHANNEL_LABEL[sale.channel]],
              ['Pemesan', sale.customer_name ?? 'Pembeli umum'],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-ink-500">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {sale.sale_items.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <div>
                  <p className="font-medium">{i.product.name}</p>
                  <p className="text-xs text-ink-500 tabular-nums">
                    {formatNumber(i.qty)} {i.product.unit} × {formatRupiah(Number(i.price))}
                  </p>
                </div>
                <span className="font-semibold tabular-nums">
                  {formatRupiah(Number(i.price) * i.qty)}
                </span>
              </li>
            ))}
          </ul>
          <div className="rounded-xl bg-canvas px-4 py-3">
            <p className="flex justify-between text-base font-bold">
              <span>Total</span>
              <span className="tabular-nums">{formatRupiah(Number(sale.total))}</span>
            </p>
            <p className="flex justify-between text-ink-700">
              <span>{PAYMENT_LABEL[sale.payment_method]}</span>
              {sale.cash_received !== null && (
                <span className="tabular-nums">
                  diterima {formatRupiah(Number(sale.cash_received))}, kembali{' '}
                  {formatRupiah(Number(sale.cash_received) - Number(sale.total))}
                </span>
              )}
            </p>
          </div>
          {sale.can_void && (
            <VoidForm
              key={sale.id}
              sale={sale}
              onDone={() => {
                onVoided();
                onClose();
              }}
            />
          )}
        </div>
      )}
    </Modal>
  );
}

function VoidForm({ sale, onDone }: { sale: SaleDetail; onDone: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open)
    return (
      <Button variant="danger-outline" onClick={() => setOpen(true)}>
        Batalkan order
      </Button>
    );
  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/sales/${sale.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      });
      toast.show('Order dibatalkan dan stok dikembalikan.');
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <Field
        label="Alasan pembatalan"
        hint="Order tetap terlihat di riwayat. Uang yang sudah diterima dikembalikan manual."
      >
        <Textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={300}
          placeholder="Mis. salah pilih produk"
          autoFocus
        />
      </Field>
      {error && <ErrorBanner message={error} />}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
          Tidak jadi
        </Button>
        <Button
          variant="danger-outline"
          loading={busy}
          disabled={reason.trim().length < 5}
          onClick={() => void submit()}
        >
          Batalkan order
        </Button>
      </div>
    </div>
  );
}
