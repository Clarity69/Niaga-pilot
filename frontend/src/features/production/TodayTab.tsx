import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/useAuth';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Notice } from '../../components/ui/Notice';
import { QtyInput } from '../../components/ui/QtyInput';
import { useToast } from '../../components/ui/toast-context';
import { CloseDayModal } from './CloseDayModal';
import { ManualPlanModal } from './ManualPlanModal';
import { api, ApiError } from '../../lib/api';
import { formatFullDay, formatNumber, formatTime } from '../../lib/format';
import { newId } from '../../lib/id';
import type { ProductionToday } from '../../lib/types';

/** Papan kerja hari ini: catat jumlah jadi, batalkan catatan, dan tutup hari. */
export function TodayTab({ day, reload }: { day: ProductionToday; reload: () => void }) {
  const { isOwner } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState<Record<string, string>>({});
  // Kunci kiriman: tetap sama sampai server memastikan tersimpan, jadi tekan dua kali tidak dobel
  const [requestId, setRequestId] = useState(newId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Jawaban server tidak diterima: isi dikunci supaya percobaan ulang mengirim hal yang sama
  const [uncertain, setUncertain] = useState(false);
  const [closing, setClosing] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [voiding, setVoiding] = useState<ProductionToday['entries'][number] | null>(null);
  const [planning, setPlanning] = useState(false);
  const closePlan = useCallback(() => setPlanning(false), []);
  const closeModal = useCallback(() => setClosing(false), []);

  const items = Object.entries(values)
    .map(([product_id, v]) => ({ product_id, qty: Number(v) }))
    .filter((i) => i.qty > 0);
  const openDay = day.unclosed_day;
  const stale = openDay !== null && openDay < day.date;
  const planned = day.plan.approved !== null;
  const madeAny = day.products.some((p) => p.produced > 0);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const { data } = await api<{ data: { total: number } }>('/api/production/entries', {
        method: 'POST',
        body: JSON.stringify({ items, client_request_id: requestId }),
      });
      toast.show(`Tersimpan: ${formatNumber(data.total)} buah jadi.`);
      setValues({});
      setRequestId(newId());
      setUncertain(false);
      reload();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      const unsure = status === 0 || status >= 500;
      setUncertain(unsure);
      setError(
        unsure
          ? 'Jawaban server tidak diterima. Tekan "Simpan lagi": jumlah yang sama tidak akan tercatat dua kali.'
          : (e as Error).message,
      );
    } finally {
      setSaving(false);
    }
  }

  const act = async (path: string, ok: string, done: () => void) => {
    try {
      await api(path, { method: 'POST', body: '{}' });
      toast.show(ok);
    } catch (e) {
      toast.show((e as Error).message, 'error');
    }
    done();
    reload();
  };

  return (
    <div className="flex flex-col gap-4">
      {stale && (
        <Notice
          tone="warning"
          action={<Button onClick={() => setClosing(true)}>Tutup {formatFullDay(openDay)}</Button>}
        >
          <strong>{formatFullDay(openDay)} belum ditutup.</strong> Hitung sisanya dulu sebelum
          mencatat produksi atau order hari ini. Setelah ada kegiatan baru, hari itu tidak bisa
          ditutup lagi.
        </Notice>
      )}
      {day.closed_today && (
        <Notice
          action={
            <Button variant="outline" onClick={() => setReopening(true)}>
              Buka kembali
            </Button>
          }
        >
          Hari ini sudah ditutup. Rencana berikutnya sudah memakai sisa hasil hitungan.
        </Notice>
      )}
      {day.plan.pending && (
        <Notice
          tone="warning"
          action={
            isOwner && (
              <Link
                to="/persetujuan"
                className="inline-flex min-h-11 items-center rounded-xl bg-primary-600 px-4 font-semibold text-on-primary"
              >
                Tinjau
              </Link>
            )
          }
        >
          Rencana hari ini masih menunggu persetujuan pemilik.
        </Notice>
      )}
      {day.plan.orders_changed && (
        <Notice tone="warning">
          Ada pesanan yang masuk atau berubah setelah rencana hari ini disetujui. Periksa menu
          Pesanan dan beri tahu pemilik.
        </Notice>
      )}

      <Card className="p-4 sm:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink-900">{formatFullDay(day.date)}</h2>
          {planned ? (
            <Badge tone="success">Rencana disetujui</Badge>
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              <Badge>{day.plan.pending ? 'Menunggu persetujuan' : 'Tidak ada rencana'}</Badge>
              {/* Pemilik lupa semalam: rencana hari ini masih bisa ditetapkan pagi harinya */}
              {isOwner && !day.plan.pending && !day.closed_today && (
                <Button variant="outline" onClick={() => setPlanning(true)}>
                  Isi rencana hari ini
                </Button>
              )}
            </span>
          )}
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-ink-500">
              <th scope="col" className="py-2 font-medium">
                Produk
              </th>
              {planned && (
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  Rencana
                </th>
              )}
              <th scope="col" className="px-2 py-2 text-right font-medium">
                Sudah jadi
              </th>
              {!day.closed_today && (
                <th scope="col" className="py-2 text-right font-medium">
                  Tambah
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {day.products.map((p) => (
              <tr key={p.id}>
                <td className="py-2 pr-2">
                  <span className="block font-medium text-ink-900">{p.name}</span>
                  <span
                    className={`block text-xs tabular-nums ${p.stock < 0 ? 'font-semibold text-accent-700' : 'text-ink-500'}`}
                  >
                    {p.stock < 0
                      ? `terjual ${formatNumber(-p.stock)} lebih dari catatan, jumlah jadi belum lengkap`
                      : `sisa ${formatNumber(p.stock)}, terjual ${formatNumber(p.sold)}`}
                    {p.reserved > 0 && `, ${formatNumber(p.reserved)} untuk pesanan`}
                  </span>
                </td>
                {planned && (
                  <td className="px-2 py-2 text-right tabular-nums text-ink-500">
                    {p.plan_qty === null ? '-' : formatNumber(p.plan_qty)}
                  </td>
                )}
                <td className="px-2 py-2 text-right font-semibold tabular-nums">
                  {formatNumber(p.produced)}
                </td>
                {!day.closed_today && (
                  <td className="py-2 text-right">
                    <QtyInput
                      value={values[p.id] ?? ''}
                      onChange={(v) => setValues((s) => ({ ...s, [p.id]: v }))}
                      disabled={saving || uncertain}
                      aria-label={`Tambah jumlah jadi ${p.name}`}
                      className="!w-16 sm:!w-20"
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {error && (
          <div className="mt-3">
            <ErrorBanner message={error} />
          </div>
        )}
        {!day.closed_today && (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
            {planned && !madeAny && items.length === 0 && (
              <Button
                variant="outline"
                onClick={() =>
                  setValues(
                    Object.fromEntries(
                      day.products
                        .filter((p) => (p.plan_qty ?? 0) > 0)
                        .map((p) => [p.id, String(p.plan_qty)]),
                    ),
                  )
                }
              >
                Isi sesuai rencana
              </Button>
            )}
            <Button loading={saving} disabled={items.length === 0} onClick={() => void save()}>
              {uncertain
                ? 'Simpan lagi'
                : items.length
                  ? `Simpan ${formatNumber(items.reduce((s, i) => s + i.qty, 0))} buah jadi`
                  : 'Simpan jumlah jadi'}
            </Button>
          </div>
        )}
      </Card>

      {day.entries.length > 0 && (
        <Card className="p-4 sm:p-5">
          <details>
            <summary className="cursor-pointer font-semibold text-ink-900">
              Catatan jumlah jadi hari ini ({day.entries.filter((e) => !e.voided_at).length})
            </summary>
            <ul className="mt-2 divide-y divide-border text-sm">
              {day.entries.map((e) => (
                <li key={e.id} className="flex min-h-11 items-center justify-between gap-3 py-1">
                  <span className={e.voided_at ? 'text-ink-500 line-through' : 'text-ink-900'}>
                    {formatTime(e.created_at)}, {e.product.name}: {formatNumber(e.qty)}
                  </span>
                  {e.voided_at ? (
                    <span className="text-xs text-ink-500">dibatalkan</span>
                  ) : (
                    !day.closed_today && (
                      <Button variant="ghost" onClick={() => setVoiding(e)}>
                        Batalkan
                      </Button>
                    )
                  )}
                </li>
              ))}
            </ul>
          </details>
        </Card>
      )}

      {openDay === day.date && (
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h2 className="font-semibold text-ink-900">Selesai berjualan?</h2>
            <p className="text-sm text-ink-500">
              Hitung sisa sekarang supaya saran untuk {formatFullDay(day.next.date)} lebih tepat.
            </p>
          </div>
          <Button onClick={() => setClosing(true)}>Tutup hari</Button>
        </Card>
      )}
      {isOwner && day.closed_today && !day.next.approved && (
        <p className="text-sm text-ink-700">
          Berikutnya: tetapkan rencana {formatFullDay(day.next.date)} di tab “Rencana berikutnya”.
        </p>
      )}

      {planning && <ManualPlanModal target={day.date} onClose={closePlan} onSaved={reload} />}
      {closing && openDay && (
        <CloseDayModal
          date={openDay}
          products={day.products}
          openOrders={openDay === day.date ? day.products.reduce((s, p) => s + p.reserved, 0) : 0}
          onClose={closeModal}
          onSaved={reload}
        />
      )}
      <ConfirmDialog
        open={reopening}
        title="Buka kembali hari ini?"
        confirmLabel="Buka kembali"
        onClose={() => setReopening(false)}
        onConfirm={() =>
          act(`/api/production/closings/${day.date}/reopen`, 'Hari dibuka kembali.', () =>
            setReopening(false),
          )
        }
      >
        Hitungan sisa yang sudah diisi dihapus dan perlu diisi ulang.
      </ConfirmDialog>
      <ConfirmDialog
        open={voiding !== null}
        title="Batalkan catatan ini?"
        confirmLabel="Batalkan catatan"
        onClose={() => setVoiding(null)}
        onConfirm={() =>
          act(`/api/production/entries/${voiding!.id}/void`, 'Catatan dibatalkan.', () =>
            setVoiding(null),
          )
        }
      >
        {voiding?.product.name} sebanyak {formatNumber(voiding?.qty ?? 0)} buah akan dikurangi dari
        stok. Catat ulang dengan jumlah yang benar.
      </ConfirmDialog>
    </div>
  );
}
