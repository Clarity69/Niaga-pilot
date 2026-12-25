import { MapPinned, Pencil, Plus, Search, Trash2, Users } from '../components/icons';
import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Input, Select } from '../components/ui/Field';
import { PageHeader } from '../components/ui/PageHeader';
import { Pagination } from '../components/ui/Pagination';
import { Skeleton, TableSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/toast-context';
import { CustomerFormModal } from '../features/customers/CustomerFormModal';
import { CustomerMap } from '../features/customers/CustomerMap';
import { useApi, useDebounced } from '../hooks/useApi';
import { api } from '../lib/api';
import { formatNumber, formatRupiahShort } from '../lib/format';
import type { AreaSales, Customer, Paged } from '../lib/types';

const PAGE_SIZE = 20;
const iconBtn =
  'flex min-h-11 min-w-11 items-center justify-center rounded-xl text-ink-500 hover:bg-canvas hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600';

export default function CustomersPage() {
  const { isOwner } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Customer | null | 'new'>(null);
  const dq = useDebounced(q);

  const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
  if (dq) params.set('q', dq);
  const { data, error, loading, reload } = useApi<Paged<Customer>>(`/api/customers?${params}`);
  const [areaDays, setAreaDays] = useState(90);
  const areas = useApi<{ data: AreaSales[] }>(`/api/analytics/by-area?days=${areaDays}`);

  const [removing, setRemoving] = useState<Customer | null>(null);
  async function remove(c: Customer) {
    try {
      await api(`/api/customers/${c.id}`, { method: 'DELETE' });
      toast.show(`${c.name} dihapus.`);
      setRemoving(null);
      reload();
    } catch (e) {
      toast.show((e as Error).message, 'error');
    }
  }

  return (
    <>
      <PageHeader
        title="Pelanggan"
        description="Sebaran pelanggan per wilayah dan data pelanggan untuk pencatatan pesanan."
        actions={
          <Button icon={<Plus size={18} aria-hidden />} onClick={() => setEditing('new')}>
            Tambah pelanggan
          </Button>
        }
      />
      <Card className="mb-6 p-5">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-semibold text-ink-900">Sebaran pelanggan per area</h2>
            <p className="text-xs text-ink-500">
              Total belanja pelanggan terdaftar, {areaDays} hari terakhir.
            </p>
          </div>
          <Select
            value={areaDays}
            onChange={(e) => setAreaDays(Number(e.target.value))}
            className="sm:w-44"
            aria-label="Periode peta"
          >
            <option value={30}>30 hari terakhir</option>
            <option value={90}>90 hari terakhir</option>
          </Select>
        </div>
        {areas.error ? (
          <ErrorBanner message={areas.error} onRetry={areas.reload} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="h-96 lg:col-span-2">
              {areas.data ? (
                <CustomerMap areas={areas.data.data} />
              ) : (
                <Skeleton className="h-full w-full" />
              )}
            </div>
            <div>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-900">
                <MapPinned size={16} className="text-primary-600" aria-hidden /> Area teratas
              </h3>
              {areas.data ? (
                <ol className="divide-y divide-border text-sm">
                  {areas.data.data.slice(0, 7).map((a, i) => (
                    <li key={a.area} className="flex items-center gap-3 py-2">
                      <span className="w-5 text-right font-semibold tabular-nums text-ink-500">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-ink-900">{a.area}</p>
                        <p className="text-xs text-ink-500 tabular-nums">
                          {formatNumber(a.customers)} pelanggan · {formatNumber(a.transactions)}{' '}
                          transaksi
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums text-ink-900">
                        {formatRupiahShort(Number(a.revenue))}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="flex flex-col gap-2">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Card>
      <Card>
        <div className="border-b border-border p-4">
          <div className="relative">
            <Search
              size={18}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500"
              aria-hidden
            />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama, nomor HP, atau area…"
              aria-label="Cari pelanggan"
              className="pl-10"
            />
          </div>
        </div>
        {error && (
          <div className="p-4">
            <ErrorBanner message={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <TableSkeleton />}
        {!error && data && data.data.length === 0 && (
          <div className="p-4">
            <EmptyState
              icon={Users}
              title="Pelanggan tidak ditemukan"
              description="Coba kata kunci lain atau tambahkan pelanggan baru."
            />
          </div>
        )}
        {!error && data && data.data.length > 0 && (
          <>
            <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
              <table className="w-full text-sm">
                <thead className="bg-canvas text-left text-sm font-medium text-ink-500">
                  <tr>
                    <th className="px-4 py-3">Nama</th>
                    <th className="px-4 py-3">Nomor HP</th>
                    <th className="px-4 py-3">Area</th>
                    <th className="px-4 py-3">
                      <span className="sr-only">Aksi</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.data.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-medium text-ink-900">{c.name}</td>
                      <td className="px-4 py-3 tabular-nums text-ink-500">
                        {c.phone ?? 'Tidak ada'}
                      </td>
                      <td className="px-4 py-3 text-ink-500">{c.area ?? 'Tidak ada'}</td>
                      <td className="px-2 py-3">
                        <div className="flex justify-end">
                          <button
                            type="button"
                            className={iconBtn}
                            onClick={() => setEditing(c)}
                            aria-label={`Ubah ${c.name}`}
                            title="Ubah"
                          >
                            <Pencil size={18} aria-hidden />
                          </button>
                          {isOwner && (
                            <button
                              type="button"
                              className={`${iconBtn} hover:text-danger-600`}
                              onClick={() => setRemoving(c)}
                              aria-label={`Hapus ${c.name}`}
                              title="Hapus"
                            >
                              <Trash2 size={18} aria-hidden />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />
          </>
        )}
      </Card>
      <CustomerFormModal
        open={editing !== null}
        customer={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={reload}
      />
      <ConfirmDialog
        open={removing !== null}
        title="Hapus pelanggan?"
        confirmLabel="Hapus pelanggan"
        onConfirm={() => (removing ? remove(removing) : undefined)}
        onClose={() => setRemoving(null)}
      >
        <strong className="font-semibold text-ink-900">{removing?.name}</strong> akan dihapus dari
        daftar pelanggan. Riwayat penjualannya tetap tersimpan, tanpa nama pelanggan.
      </ConfirmDialog>
    </>
  );
}
