import { useState } from 'react';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Select } from '../../components/ui/Field';
import { History } from '../../components/icons';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useApi } from '../../hooks/useApi';
import { formatDayLong, formatNumber } from '../../lib/format';
import type { ProductionDay } from '../../lib/types';

const num = 'px-3 py-2 text-right tabular-nums';
const signed = (n: number) => (n === 0 ? '0' : `${n > 0 ? '+' : '−'}${formatNumber(Math.abs(n))}`);

/** Riwayat per hari atau per produk: dibuat, terjual, sisa, dibuang, selisih. */
export function HistoryTab() {
  const [by, setBy] = useState<'day' | 'product'>('day');
  const { data, error, loading, reload } = useApi<{ data: ProductionDay[] }>(
    '/api/production/history?days=14',
  );
  const groups = new Map<string, { label: string; rows: ProductionDay[] }>();
  for (const r of data?.data ?? []) {
    const key = by === 'day' ? r.day : r.product_id;
    if (!groups.has(key))
      groups.set(key, { label: by === 'day' ? formatDayLong(r.day) : r.name, rows: [] });
    groups.get(key)!.rows.push(r);
  }
  const list = [...groups.entries()];
  if (by === 'day') list.sort((a, b) => b[0].localeCompare(a[0]));
  const sum = (rows: ProductionDay[], f: (r: ProductionDay) => number | null) =>
    rows.reduce((s, r) => s + (f(r) ?? 0), 0);

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
        <h2 className="font-semibold text-ink-900">14 hari terakhir</h2>
        <div className="w-40">
          <Select
            aria-label="Kelompokkan"
            value={by}
            onChange={(e) => setBy(e.target.value as 'day' | 'product')}
          >
            <option value="day">Per hari</option>
            <option value="product">Per produk</option>
          </Select>
        </div>
      </div>
      {error && (
        <div className="p-4">
          <ErrorBanner message={error} onRetry={reload} />
        </div>
      )}
      {loading && !data && <TableSkeleton />}
      {data && list.length === 0 && (
        <div className="p-4">
          <EmptyState icon={History} title="Belum ada catatan produksi" />
        </div>
      )}
      {list.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-canvas text-left text-xs text-ink-500">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  {by === 'day' ? 'Hari' : 'Produk'}
                </th>
                {['Rencana', 'Dibuat', 'Terjual', 'Sisa bagus', 'Dibuang', 'Selisih'].map((h) => (
                  <th key={h} scope="col" className="px-3 py-2 text-right font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.map(([key, { label, rows }]) => {
                const made = sum(rows, (r) => r.produced);
                const wasted = sum(rows, (r) => r.wasted);
                const closed = rows.every((r) => r.closed);
                const planned = rows.some((r) => r.planned !== null);
                const none = <span className="text-ink-500">belum</span>;
                return (
                  <tr key={key}>
                    <th scope="row" className="px-4 py-2 text-left font-medium text-ink-900">
                      {label}
                    </th>
                    <td className={`${num} text-ink-500`}>
                      {planned ? formatNumber(sum(rows, (r) => r.planned)) : '-'}
                    </td>
                    <td className={num}>{formatNumber(made)}</td>
                    <td className={num}>{formatNumber(sum(rows, (r) => r.sold + r.sold_order))}</td>
                    <td className={num}>
                      {by === 'day' && !closed ? none : formatNumber(sum(rows, (r) => r.kept))}
                    </td>
                    <td
                      className={`${num} ${made && wasted / made > 0.25 ? 'font-semibold text-danger-600' : ''}`}
                    >
                      {by === 'day' && !closed ? none : formatNumber(wasted)}
                      {made > 0 && wasted > 0 && (
                        <span className="ml-1 text-xs">({Math.round((wasted / made) * 100)}%)</span>
                      )}
                    </td>
                    <td className={num}>
                      {by === 'day' && !closed ? none : signed(sum(rows, (r) => r.difference))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="border-t border-border px-4 py-3 text-xs text-ink-500">
        Terjual termasuk pesanan khusus. Selisih minus berarti hitungan fisik kurang dari catatan.
        Dibuang ditandai merah bila lebih dari 25% yang dibuat.
      </p>
    </Card>
  );
}
