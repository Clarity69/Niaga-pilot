import { useState } from 'react';
import { PackageOpen, Search } from '../../components/icons';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Field';
import { Skeleton } from '../../components/ui/Skeleton';
import { formatNumber, formatRupiah } from '../../lib/format';
import type { Product } from '../../lib/types';

/** Daftar produk yang disentuh kasir, dengan sisa stok dan jumlah yang sudah dipesan pelanggan. */
export function ProductPicker({
  products,
  failed,
  reserved,
  inCart,
  locked,
  onAdd,
}: {
  /** null selama masih dimuat. */
  products: Product[] | null;
  failed: boolean;
  reserved: Map<string, number>;
  inCart: Map<string, number>;
  locked: boolean;
  onAdd: (productId: string) => void;
}) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const categories = [...new Set((products ?? []).map((p) => p.category))];
  const shown = (products ?? []).filter(
    (p) =>
      (!category || p.category === category) &&
      p.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <section aria-label="Pilih produk">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {['', ...categories].map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
              category === c ? 'bg-primary-600 text-on-primary' : 'bg-well text-ink-700'
            }`}
          >
            {c || 'Semua'}
          </button>
        ))}
        <div className="relative min-w-40 flex-1">
          <Search
            size={16}
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500"
          />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari produk"
            aria-label="Cari produk"
            className="pl-9"
          />
        </div>
      </div>
      {!products && !failed && <Skeleton className="h-64 w-full" />}
      {products && shown.length === 0 && (
        <EmptyState
          icon={PackageOpen}
          title="Produk tidak ditemukan"
          description="Ubah kata kunci, atau tambahkan produk di menu Produk & Stok."
        />
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {shown.map((p) => {
          const qty = inCart.get(p.id) ?? 0;
          const left = p.stock - qty;
          const hold = reserved.get(p.id) ?? 0;
          const tight = left < hold || left <= 0;
          return (
            <li key={p.id}>
              <button
                type="button"
                disabled={locked}
                onClick={() => onAdd(p.id)}
                className={`relative flex h-full min-h-28 w-full flex-col justify-between rounded-2xl border bg-surface p-3 text-left transition-colors duration-[120ms] hover:border-primary-600 disabled:opacity-60 ${
                  qty ? 'border-primary-600 bg-primary-50' : 'border-border'
                }`}
              >
                <span className={`text-sm font-semibold text-ink-900 ${qty ? 'pr-8' : ''}`}>
                  {p.name}
                </span>
                {qty > 0 && (
                  <span className="absolute right-2 top-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-primary-600 px-1.5 text-sm font-bold tabular-nums text-on-primary">
                    {qty}
                  </span>
                )}
                <span className="mt-2">
                  <span className="block text-sm tabular-nums text-ink-700">
                    {formatRupiah(p.sale_price)}
                  </span>
                  <span
                    className={`block text-xs tabular-nums ${tight ? 'font-semibold text-accent-700' : 'text-ink-500'}`}
                  >
                    {left > 0 ? `sisa ${formatNumber(left)}` : 'stok tercatat habis'}
                    {hold > 0 && `, ${formatNumber(hold)} untuk pesanan`}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
