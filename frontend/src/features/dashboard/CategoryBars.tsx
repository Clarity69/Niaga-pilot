import { formatRupiahShort } from '../../lib/format';
import type { CategorySales } from '../../lib/types';

/**
 * Porsi omzet per kategori sebagai daftar bilah horizontal (bukan donat): nama, persen dan
 * omzet terbaca langsung, kategori kecil tetap terlihat, dan satu warna cukup karena setiap
 * bilah sudah berlabel. Gaya bilah sama dengan "Produk terlaris".
 */
export function CategoryBars({ data }: { data: CategorySales[] }) {
  const rows = data.filter((c) => Number(c.revenue) > 0);
  const total = rows.reduce((s, c) => s + Number(c.revenue), 0);
  if (!rows.length) return <p className="py-6 text-sm text-ink-500">Belum ada penjualan.</p>;
  return (
    <ul className="flex flex-col gap-3.5">
      {rows.map((c) => {
        const share = total ? Number(c.revenue) / total : 0;
        const pct = Math.round(share * 100);
        return (
          <li key={c.category}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-medium text-ink-900">{c.category}</span>
              <span className="shrink-0 tabular-nums text-ink-500">
                {formatRupiahShort(Number(c.revenue))}
                <span className="ml-2 inline-block w-9 text-right font-semibold text-ink-900">
                  {pct < 1 && share > 0 ? '<1' : pct}%
                </span>
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-well" aria-hidden>
              <div
                className="h-full w-full origin-left rounded-full bg-primary-600"
                style={{ transform: `scaleX(${share})` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
