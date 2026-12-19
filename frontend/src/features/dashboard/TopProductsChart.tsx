import { formatNumber, formatRupiah } from '../../lib/format';
import type { TopProduct } from '../../lib/types';

/**
 * Produk terlaris berdasarkan omzet, sebagai tabel dengan bilah porsi omzet
 * (pola "Top Products" dari referensi Figma). Porsi dihitung terhadap total produk yang tampil.
 */
export function TopProductsChart({ data }: { data: TopProduct[] }) {
  const total = data.reduce((s, p) => s + Number(p.revenue), 0);
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-ink-500">
        <tr className="border-b border-border">
          <th scope="col" className="w-8 py-2 pr-2 font-medium">
            #
          </th>
          <th scope="col" className="py-2 pr-3 font-medium">
            Produk
          </th>
          <th scope="col" className="hidden w-2/5 py-2 pr-3 font-medium sm:table-cell">
            Porsi omzet
          </th>
          <th scope="col" className="py-2 text-right font-medium">
            Omzet
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {data.map((p, i) => {
          const share = total ? Number(p.revenue) / total : 0;
          return (
            <tr key={p.product_id}>
              <td className="py-2.5 pr-2 tabular-nums text-ink-500">
                {String(i + 1).padStart(2, '0')}
              </td>
              <td className="py-2.5 pr-3">
                <p className="font-medium text-ink-900">{p.name}</p>
                <p className="text-xs text-ink-500 tabular-nums">{formatNumber(p.units)} terjual</p>
              </td>
              <td className="hidden py-2.5 pr-3 sm:table-cell">
                <div className="flex items-center gap-3">
                  <div
                    className="h-1.5 flex-1 overflow-hidden rounded-full bg-well"
                    role="img"
                    aria-label={`${Math.round(share * 100)}% dari omzet produk teratas`}
                  >
                    <div
                      className="h-full w-full origin-left rounded-full bg-primary-600"
                      style={{ transform: `scaleX(${share})` }}
                    />
                  </div>
                  <span className="w-11 rounded-full bg-primary-50 py-0.5 text-center text-xs font-semibold tabular-nums text-primary-700">
                    {Math.round(share * 100)}%
                  </span>
                </div>
              </td>
              <td className="py-2.5 text-right font-semibold tabular-nums text-ink-900">
                {formatRupiah(Number(p.revenue))}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
