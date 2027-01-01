import {
  History,
  PackageOpen,
  Pencil,
  Plus,
  Search,
  ArrowUpDown,
  PowerOff,
  RotateCw,
} from '../components/icons';
import { useMemo, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Input, Select } from '../components/ui/Field';
import { RowMenu, type MenuItem } from '../components/ui/Menu';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/toast-context';
import { Term } from '../components/ui/Term';
import { ClassificationBadge } from '../features/products/ClassificationBadge';
import { LABEL_META } from '../features/products/classificationMeta';
import { MovementHistoryModal } from '../features/products/MovementHistoryModal';
import { ProductFormModal } from '../features/products/ProductFormModal';
import { StockBar } from '../features/products/StockBar';
import { StockMovementModal } from '../features/products/StockMovementModal';
import { useApi, useDebounced } from '../hooks/useApi';
import { env } from '../lib/env';
import { api } from '../lib/api';
import { formatNumber, formatRupiah } from '../lib/format';
import type { Product, ProductClassification, ProductLabel, Supplier } from '../lib/types';

type Status = 'active' | 'critical' | 'inactive' | 'all';

const iconBtn =
  'flex min-h-11 min-w-11 items-center justify-center rounded-xl text-ink-500 hover:bg-canvas hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600';

export default function ProductsPage() {
  const { isOwner } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<Status>('active');
  const [kind, setKind] = useState<'all' | 'menu' | 'raw'>('all');
  const debouncedQ = useDebounced(q);

  const params = new URLSearchParams({ status });
  if (debouncedQ) params.set('q', debouncedQ);
  if (category) params.set('category', category);
  if (kind !== 'all') params.set('kind', kind);
  const { data, error, loading, reload } = useApi<{ data: Product[] }>(`/api/products?${params}`);
  // Daftar kategori & supplier untuk filter dan form (semua produk, tanpa filter)
  const all = useApi<{ data: Product[] }>('/api/products?status=all');
  const suppliers = useApi<{ data: Supplier[] }>(env.legacy ? '/api/suppliers' : null);
  // Klasifikasi model dimuat terpisah: tabel tetap tampil walau AI service lambat/tidak tersedia.
  const classification = useApi<{ data: ProductClassification[]; model_version: string | null }>(
    env.legacy ? '/api/products/classification' : null,
  );
  const labels = useMemo(
    () => new Map((classification.data?.data ?? []).map((c) => [c.product_id, c])),
    [classification.data],
  );
  const [labelFilter, setLabelFilter] = useState<ProductLabel | ''>('');
  const categories = useMemo(
    () => [...new Set((all.data?.data ?? []).map((p) => p.category))].sort(),
    [all.data],
  );

  const [editing, setEditing] = useState<Product | null | 'new'>(null);
  const [moving, setMoving] = useState<Product | null>(null);
  const [history, setHistory] = useState<Product | null>(null);
  const [deactivating, setDeactivating] = useState<Product | null>(null);

  const refresh = () => {
    reload();
    all.reload();
    if (env.legacy) classification.reload();
  };

  async function toggleActive(p: Product) {
    try {
      if (p.is_active) {
        await api(`/api/products/${p.id}`, { method: 'DELETE' });
        toast.show(`${p.name} dinonaktifkan.`);
      } else {
        await api(`/api/products/${p.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: true }),
        });
        toast.show(`${p.name} diaktifkan kembali.`);
      }
      setDeactivating(null);
      refresh();
    } catch (e) {
      toast.show((e as Error).message, 'error');
    }
  }

  /** Aksi yang jarang dipakai masuk menu "⋯"; yang berisiko dipisah garis di paling bawah. */
  function rowActions(p: Product): MenuItem[] {
    const items: MenuItem[] = [];
    // Produk buatan harian punya jalurnya sendiri di menu Produksi
    if (p.is_active && !p.is_produced)
      items.push({
        key: 'move',
        label: 'Catat mutasi stok',
        icon: <ArrowUpDown size={16} />,
        onSelect: () => setMoving(p),
      });
    items.push({
      key: 'history',
      label: 'Lihat riwayat stok',
      icon: <History size={16} />,
      onSelect: () => setHistory(p),
    });
    if (isOwner)
      items.push(
        p.is_active
          ? {
              key: 'off',
              label: 'Nonaktifkan produk',
              icon: <PowerOff size={16} />,
              tone: 'danger',
              separated: true,
              onSelect: () => setDeactivating(p),
            }
          : {
              key: 'on',
              label: 'Aktifkan kembali',
              icon: <RotateCw size={16} />,
              separated: true,
              onSelect: () => void toggleActive(p),
            },
      );
    return items;
  }

  const rows = (data?.data ?? []).filter(
    (p) => !labelFilter || labels.get(p.id)?.label === labelFilter,
  );
  const criticalCount = (all.data?.data ?? []).filter(
    (p) => p.is_active && !p.is_produced && p.stock <= p.min_stock,
  ).length;

  return (
    <>
      <PageHeader
        title="Produk & Stok"
        description="Atur menu dan harga, serta pantau stok minuman dan barang lain."
        actions={
          isOwner && (
            <Button icon={<Plus size={18} aria-hidden />} onClick={() => setEditing('new')}>
              Tambah produk
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search
              size={18}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500"
              aria-hidden
            />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama atau kode produk…"
              aria-label="Cari produk"
              className="pl-10"
            />
          </div>
          <Select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter kategori"
            className="md:w-48"
          >
            <option value="">Semua kategori</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Select
            value={kind}
            onChange={(e) => setKind(e.target.value as 'all' | 'menu' | 'raw')}
            aria-label="Filter jenis"
            className="md:w-48"
          >
            <option value="all">Menu dan bahan baku</option>
            <option value="menu">Menu yang dijual</option>
            <option value="raw">Bahan baku</option>
          </Select>
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as Status)}
            aria-label="Filter status"
            className="md:w-48"
          >
            <option value="active">Produk aktif</option>
            <option value="critical">
              Stok kritis{criticalCount ? ` (${criticalCount})` : ''}
            </option>
            <option value="inactive">Nonaktif</option>
            <option value="all">Semua produk</option>
          </Select>
          {env.legacy && (
            <Select
              value={labelFilter}
              onChange={(e) => setLabelFilter(e.target.value as ProductLabel | '')}
              aria-label="Filter klasifikasi"
              className="md:w-48"
              disabled={!classification.data}
            >
              <option value="">Semua klasifikasi</option>
              {(Object.keys(LABEL_META) as ProductLabel[]).map((l) => (
                <option key={l} value={l}>
                  {LABEL_META[l].text} ({[...labels.values()].filter((c) => c.label === l).length})
                </option>
              ))}
            </Select>
          )}
        </div>
        {classification.error && (
          <p className="border-b border-border bg-canvas px-4 py-2 text-xs text-ink-500">
            Klasifikasi produk sementara tidak tersedia: {classification.error}{' '}
            <button
              type="button"
              onClick={classification.reload}
              className="font-semibold text-primary-600 underline"
            >
              Coba lagi
            </button>
          </p>
        )}

        {error && (
          <div className="p-4">
            <ErrorBanner message={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <TableSkeleton />}
        {!error && data && rows.length === 0 && (
          <div className="p-4">
            <EmptyState
              icon={PackageOpen}
              title="Tidak ada produk"
              description="Coba ubah kata kunci atau filter."
            />
          </div>
        )}
        {!error && rows.length > 0 && (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-canvas text-left text-sm font-medium text-ink-500">
                <tr>
                  <th className="px-4 py-3">Produk</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3 text-right">Harga</th>
                  <th className="px-4 py-3">Stok</th>
                  {env.legacy && (
                    <>
                      <th className="px-4 py-3">Klasifikasi</th>
                      <th className="px-4 py-3">
                        <Term>Supplier</Term>
                      </th>
                    </>
                  )}
                  <th className="px-4 py-3 text-right">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((p) => (
                  <tr key={p.id} className={p.is_active ? '' : 'bg-canvas/60 text-ink-500'}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink-900">{p.name}</p>
                      <p className="text-xs text-ink-500">
                        <span className="font-mono">{p.sku}</span>
                        {p.is_raw_material && (
                          <span className="ml-2">
                            <Badge tone="info">Bahan baku</Badge>
                          </span>
                        )}
                        {!p.is_active && (
                          <span className="ml-2">
                            <Badge>Nonaktif</Badge>
                          </span>
                        )}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-ink-500">{p.category}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {p.is_raw_material ? (
                        <span className="text-ink-500">Tidak dijual</span>
                      ) : (
                        formatRupiah(p.price)
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {p.is_produced ? (
                        <span className="tabular-nums text-ink-900">
                          {formatNumber(p.stock)} {p.unit}
                          <span className="block text-xs text-ink-500">dibuat harian</span>
                        </span>
                      ) : (
                        <StockBar stock={p.stock} min={p.min_stock} unit={p.unit} />
                      )}
                    </td>
                    {env.legacy && (
                      <>
                        {' '}
                        <td className="px-4 py-3">
                          {labels.get(p.id) ? (
                            <ClassificationBadge c={labels.get(p.id)!} />
                          ) : p.is_raw_material ? (
                            <span className="text-ink-500">Bahan baku</span>
                          ) : classification.loading ? (
                            <span
                              className="inline-block h-6 w-20 animate-pulse rounded-full bg-border motion-reduce:animate-none"
                              aria-label="Memuat klasifikasi"
                            />
                          ) : (
                            <span className="text-ink-500">Tidak ada</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {p.supplier ? (
                            <div className="flex flex-col items-start gap-1">
                              <span className="text-ink-900">{p.supplier.name}</span>
                              {p.supplier.is_local && <Badge tone="primary">Lokal</Badge>}
                            </div>
                          ) : (
                            <span className="text-ink-500">Tidak ada</span>
                          )}
                        </td>
                      </>
                    )}
                    <td className="px-2 py-3">
                      <div className="flex justify-end">
                        {isOwner && (
                          <button
                            type="button"
                            className={iconBtn}
                            onClick={() => setEditing(p)}
                            aria-label={`Ubah ${p.name}`}
                            title="Ubah produk"
                          >
                            <Pencil size={18} aria-hidden />
                          </button>
                        )}
                        <RowMenu
                          label={`Aksi lain untuk ${p.name}`}
                          items={rowActions(p)}
                          className={iconBtn}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ProductFormModal
        open={editing !== null}
        product={editing === 'new' ? null : editing}
        categories={categories}
        suppliers={suppliers.data?.data ?? []}
        onClose={() => setEditing(null)}
        onSaved={refresh}
      />
      <StockMovementModal
        product={moving}
        isOwner={isOwner}
        onClose={() => setMoving(null)}
        onSaved={refresh}
      />
      <MovementHistoryModal product={history} onClose={() => setHistory(null)} />
      <ConfirmDialog
        open={deactivating !== null}
        title="Nonaktifkan produk?"
        confirmLabel="Nonaktifkan produk"
        onConfirm={() => (deactivating ? toggleActive(deactivating) : undefined)}
        onClose={() => setDeactivating(null)}
      >
        <strong className="font-semibold text-ink-900">{deactivating?.name}</strong> tidak bisa
        dijual lagi, tetapi riwayat stok dan penjualannya tetap tersimpan. Anda bisa mengaktifkannya
        kembali kapan saja.
      </ConfirmDialog>
    </>
  );
}
