import { MapPinned, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Input } from '../components/ui/Field';
import { PageHeader } from '../components/ui/PageHeader';
import { Pagination } from '../components/ui/Pagination';
import { TableSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/toast-context';
import { CustomerFormModal } from '../features/customers/CustomerFormModal';
import { useApi, useDebounced } from '../hooks/useApi';
import { api } from '../lib/api';
import type { Customer, Paged } from '../lib/types';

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

  async function remove(c: Customer) {
    if (
      !window.confirm(
        `Hapus pelanggan "${c.name}"? Riwayat penjualannya tetap tersimpan tanpa nama pelanggan.`,
      )
    )
      return;
    try {
      await api(`/api/customers/${c.id}`, { method: 'DELETE' });
      toast.show(`${c.name} dihapus.`);
      reload();
    } catch (e) {
      toast.show((e as Error).message, 'error');
    }
  }

  return (
    <>
      <PageHeader
        title="Pelanggan"
        description="Data pelanggan untuk pencatatan pesanan dan analisis wilayah."
        actions={
          <Button icon={<Plus size={18} aria-hidden />} onClick={() => setEditing('new')}>
            Tambah pelanggan
          </Button>
        }
      />
      <Card className="mb-6 flex items-center gap-3 p-4 text-sm text-ink-500">
        <MapPinned size={20} className="text-primary-600" aria-hidden />
        Peta sebaran pelanggan per wilayah akan tampil di sini pada fase F5.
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
                <thead className="bg-canvas text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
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
                      <td className="px-4 py-3 tabular-nums text-ink-500">{c.phone ?? '—'}</td>
                      <td className="px-4 py-3 text-ink-500">{c.area ?? '—'}</td>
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
                              onClick={() => void remove(c)}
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
    </>
  );
}
