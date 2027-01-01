import { QtyInput } from '../../components/ui/QtyInput';
import { formatNumber, formatRupiah } from '../../lib/format';
import type { PlanItem } from '../../lib/types';

/** "laku ±12, pesanan 30, sisa 4": dasar angka saran, dalam bahasa sehari-hari. */
function basis(i: PlanItem) {
  const parts = [i.basis.days_used === 0 ? 'belum ada data penjualan' : `laku ±${i.forecast_qty}`];
  if (i.order_qty) parts.push(`pesanan ${i.order_qty}`);
  if (i.leftover_qty) parts.push(`sisa ${i.leftover_qty}`);
  return parts.join(', ');
}

/** Tabel saran produksi; bila `onChange` diisi, pemilik bisa mengoreksi jumlah per produk. */
export function PlanTable({
  items,
  values,
  onChange,
  disabled,
}: {
  items: PlanItem[];
  values: Record<string, string>;
  onChange?: (productId: string, v: string) => void;
  disabled?: boolean;
}) {
  const qty = (i: PlanItem) => Number(values[i.product_id] ?? i.suggested_qty);
  const total = items.reduce((s, i) => s + qty(i), 0);
  const cost = items.reduce((s, i) => s + qty(i) * i.unit_cost, 0);
  const groups = [...new Set(items.map((i) => i.category))];
  return (
    <div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-ink-500">
            <th scope="col" className="py-2 font-medium">
              Produk
            </th>
            <th scope="col" className="px-2 py-2 text-right font-medium">
              Saran
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              Dibuat
            </th>
          </tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g} className="divide-y divide-border border-b border-border">
            {groups.length > 1 && (
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={3}
                  className="pt-3 pb-1 text-left text-xs font-semibold text-ink-500"
                >
                  {g}
                </th>
              </tr>
            )}
            {items
              .filter((i) => i.category === g)
              .map((i) => {
                const low = values[i.product_id] !== '' && qty(i) < i.order_qty;
                return (
                  <tr key={i.product_id}>
                    <td className="py-2 pr-2">
                      <span className="block font-medium text-ink-900">{i.name}</span>
                      <span className="block text-xs text-ink-500">{basis(i)}</span>
                      {(i.basis.soldout_days ?? 0) > 0 && (
                        <span className="block text-xs text-accent-700">
                          habis {i.basis.soldout_days} dari {i.basis.days_seen ?? 6} hari buka
                          terakhir
                        </span>
                      )}
                      {i.basis.adjustments?.map((a) => (
                        <span key={a} className="block text-xs text-ink-700">
                          {a}
                        </span>
                      ))}
                      {low && (
                        <span className="block text-xs font-semibold text-danger-600">
                          Kurang dari pesanan pelanggan ({i.order_qty})
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums text-ink-500">
                      {formatNumber(i.suggested_qty)}
                    </td>
                    <td className="py-2 text-right">
                      {onChange ? (
                        <QtyInput
                          value={values[i.product_id] ?? String(i.suggested_qty)}
                          onChange={(v) => onChange(i.product_id, v)}
                          disabled={disabled}
                          invalid={low}
                          aria-label={`Jumlah ${i.name} yang dibuat`}
                        />
                      ) : (
                        <strong className="tabular-nums text-ink-900">
                          {formatNumber(qty(i))}
                        </strong>
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        ))}
      </table>
      <p className="mt-3 flex flex-wrap justify-between gap-2 font-semibold text-ink-900">
        <span className="tabular-nums">Total {formatNumber(total)} buah</span>
        <span className="tabular-nums">Perkiraan modal {formatRupiah(cost)}</span>
      </p>
    </div>
  );
}

export function PlanNotes({
  orders,
  warnings,
}: {
  orders?: { title: string; customer_name: string; due_time: string | null; pieces: number }[];
  warnings?: string[];
}) {
  return (
    <>
      {!!orders?.length && (
        <div className="text-sm">
          <p className="font-semibold text-ink-700">Pesanan yang sudah dihitung</p>
          <ul className="mt-1 list-disc pl-5 text-ink-900">
            {orders.map((o, k) => (
              <li key={k}>
                {o.title}, {o.customer_name}: {formatNumber(o.pieces)} buah
                {o.due_time && `, diambil ${o.due_time.slice(0, 5)}`}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!warnings?.length && (
        <div className="rounded-xl bg-accent-500/10 px-3 py-2 text-sm text-ink-900">
          <p className="font-semibold">Perlu diperhatikan</p>
          <ul className="mt-1 list-disc pl-5">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
