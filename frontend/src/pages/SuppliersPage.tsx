import { ClipboardList, Mail, Pencil, Phone, Plus, Truck, Webhook } from '../components/icons';
import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton, TableSkeleton } from '../components/ui/Skeleton';
import { Term } from '../components/ui/Term';
import { useToast } from '../components/ui/toast-context';
import { SupplierFormModal } from '../features/suppliers/SupplierFormModal';
import { useApi } from '../hooks/useApi';
import { api } from '../lib/api';
import { formatDate, formatNumber, formatRupiah } from '../lib/format';
import { PO_STATUS } from '../lib/labels';
import type { PurchaseOrder, Supplier } from '../lib/types';

export default function SuppliersPage() {
  const { isOwner } = useAuth();
  const suppliers = useApi<{ data: Supplier[] }>('/api/suppliers');
  const pos = useApi<{ data: PurchaseOrder[] }>('/api/purchase-orders');
  const [editing, setEditing] = useState<Supplier | null | 'new'>(null);
  const [receiving, setReceiving] = useState<PurchaseOrder | null>(null);
  const toast = useToast();

  const receive = async () => {
    if (!receiving) return;
    try {
      await api(`/api/purchase-orders/${receiving.id}/receive`, { method: 'POST' });
      toast.show('Barang diterima. Stok sudah bertambah.', 'success');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Gagal menerima barang.', 'error');
    }
    setReceiving(null);
    pos.reload();
  };

  return (
    <>
      <PageHeader
        title={
          <>
            <Term>Supplier</Term> & PO
          </>
        }
        description={
          <>
            Daftar pemasok dan <Term>purchase order</Term> (PO). PO dikirim hanya setelah disetujui
            pemilik usaha.
          </>
        }
        actions={
          isOwner && (
            <Button icon={<Plus size={18} aria-hidden />} onClick={() => setEditing('new')}>
              Tambah <Term>supplier</Term>
            </Button>
          )
        }
      />

      {suppliers.error && <ErrorBanner message={suppliers.error} onRetry={suppliers.reload} />}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {suppliers.loading &&
          !suppliers.data &&
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-40" />)}
        {suppliers.data?.data.map((s) => (
          <Card key={s.id} className="flex flex-col gap-3 p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-xl bg-primary-50 p-2 text-primary-600">
                  <Truck size={18} aria-hidden />
                </span>
                {s.is_local ? <Badge tone="primary">Lokal</Badge> : <Badge>Luar daerah</Badge>}
              </div>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setEditing(s)}
                  aria-label={`Ubah ${s.name}`}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-ink-500 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                >
                  <Pencil size={18} aria-hidden />
                </button>
              )}
            </div>
            <p className="font-semibold text-ink-900">{s.name}</p>
            <ul className="flex flex-col gap-1 text-xs text-ink-500">
              {s.contact && (
                <li className="flex items-center gap-2">
                  <Phone size={14} aria-hidden /> {s.contact}
                </li>
              )}
              {s.email && (
                <li className="flex items-center gap-2 break-all">
                  <Mail size={14} aria-hidden /> {s.email}
                </li>
              )}
              <li className="flex items-center gap-2">
                <Webhook size={14} aria-hidden />{' '}
                {s.webhook_url ? (
                  <>
                    Punya <Term>webhook</Term> sendiri
                  </>
                ) : (
                  <>
                    <Term>Webhook</Term> bawaan sistem
                  </>
                )}
              </li>
            </ul>
            <p className="mt-auto text-sm text-ink-900 tabular-nums">
              {formatNumber(s.product_count)} produk dipasok
            </p>
          </Card>
        ))}
      </div>

      <h2 className="mb-3 text-lg font-semibold text-ink-900">
        <Term>Purchase order</Term>
      </h2>
      <Card>
        {pos.error && (
          <div className="p-4">
            <ErrorBanner message={pos.error} onRetry={pos.reload} />
          </div>
        )}
        {pos.loading && !pos.data && <TableSkeleton rows={3} />}
        {pos.data && pos.data.data.length === 0 && (
          <div className="p-4">
            <EmptyState
              icon={ClipboardList}
              title="Belum ada PO"
              description={
                <>
                  Minta <Term>agent</Term> memeriksa stok yang menipis; ia akan menyiapkan{' '}
                  <Term>draft</Term> PO untuk Anda setujui.
                </>
              }
            />
          </div>
        )}
        {pos.data && pos.data.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-canvas text-left text-sm font-medium text-ink-500">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">
                    <Term>Supplier</Term>
                  </th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Item</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Tindakan</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {pos.data.data.map((po) => (
                  <tr key={po.id}>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(po.created_at)}</td>
                    <td className="px-4 py-3">{po.supplier?.name ?? 'Tidak ada'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={PO_STATUS[po.status].tone}>{PO_STATUS[po.status].label}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatNumber(po.item_count)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {formatRupiah(Number(po.total))}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {po.status === 'sent' && (
                        <Button variant="outline" onClick={() => setReceiving(po)}>
                          Terima barang
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <ConfirmDialog
        open={receiving !== null}
        title="Terima barang"
        confirmLabel="Terima barang"
        onConfirm={receive}
        onClose={() => setReceiving(null)}
      >
        Barang dari {receiving?.supplier?.name ?? 'pemasok'} senilai{' '}
        {formatRupiah(Number(receiving?.total ?? 0))} akan ditambahkan ke stok. Pastikan barangnya
        sudah sampai; penerimaan tidak bisa dibatalkan.
      </ConfirmDialog>
      <SupplierFormModal
        open={editing !== null}
        supplier={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={suppliers.reload}
      />
    </>
  );
}
