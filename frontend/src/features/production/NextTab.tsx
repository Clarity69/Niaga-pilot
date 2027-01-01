import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/useAuth';
import { Bot, ClipboardList, Hand, Pencil } from '../../components/icons';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Notice } from '../../components/ui/Notice';
import { Term } from '../../components/ui/Term';
import { ManualPlanModal } from './ManualPlanModal';
import { ASK_PLAN } from '../../lib/agentSuggestions';
import { formatFullDay, formatNumber } from '../../lib/format';
import type { PlanState } from '../../lib/types';

const linkButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold';

/** Status rencana hari produksi berikutnya. Hanya pemilik yang bisa menyusun atau mengubahnya. */
export function NextTab({
  next,
  closedToday,
  reload,
}: {
  next: PlanState & { date: string };
  closedToday: boolean;
  reload: () => void;
}) {
  const { isOwner } = useAuth();
  const [manual, setManual] = useState(false);
  const closeManual = useCallback(() => setManual(false), []);
  const plan = next.approved;
  const actions = isOwner && (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Link
        to={`/agent?instruksi=${encodeURIComponent(ASK_PLAN)}`}
        className={`${linkButton} ${plan ? 'border border-border text-ink-900 hover:border-ink-500' : 'bg-primary-600 text-on-primary hover:bg-primary-700'}`}
      >
        <Bot size={18} aria-hidden />{' '}
        <span>
          Minta <Term>agent</Term> menyusun
        </span>
      </Link>
      <Button
        variant="outline"
        icon={<Pencil size={16} aria-hidden />}
        onClick={() => setManual(true)}
      >
        {plan ? 'Ubah sendiri' : 'Isi sendiri'}
      </Button>
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      {next.pending && (
        <Notice
          tone="warning"
          action={
            isOwner && (
              <Link to="/persetujuan" className={`${linkButton} bg-primary-600 text-on-primary`}>
                <Hand size={16} aria-hidden /> Tinjau
              </Link>
            )
          }
        >
          Ada rencana {formatFullDay(next.date)} yang menunggu persetujuan pemilik.
        </Notice>
      )}
      {plan && next.orders_changed && (
        <Notice tone="warning">
          Ada pesanan yang masuk atau berubah setelah rencana ini disetujui.
          {isOwner ? ' Susun ulang supaya pesanannya ikut dihitung.' : ' Beri tahu pemilik.'}
        </Notice>
      )}
      {plan ? (
        <Card className="max-w-3xl p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-ink-900">{formatFullDay(next.date)}</h2>
            <Badge tone="success">Disetujui {plan.approver?.full_name}</Badge>
          </div>
          <ul className="divide-y divide-border border-y border-border text-sm">
            {plan.items
              .filter((i) => i.final_qty > 0)
              .sort(
                (a, b) =>
                  a.product.category.localeCompare(b.product.category) ||
                  a.product.name.localeCompare(b.product.name),
              )
              .map((i) => (
                <li key={i.product_id} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-ink-900">
                    {i.product.name}
                    {i.order_qty > 0 && (
                      <span
                        className={`block text-xs ${i.final_qty < i.order_qty ? 'font-medium text-accent-700' : 'text-ink-500'}`}
                      >
                        {i.final_qty < i.order_qty
                          ? `kurang dari pesanan (${formatNumber(i.order_qty)}), sisanya harus dari sisa hari ini`
                          : `termasuk ${formatNumber(i.order_qty)} untuk pesanan`}
                      </span>
                    )}
                  </span>
                  <strong className="text-lg tabular-nums text-ink-900">
                    {formatNumber(i.final_qty)}
                  </strong>
                </li>
              ))}
          </ul>
          <p className="my-3 font-semibold tabular-nums">
            Total {formatNumber(plan.items.reduce((s, i) => s + i.final_qty, 0))} buah
          </p>
          {actions}
        </Card>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title={`Rencana ${formatFullDay(next.date)} belum ditetapkan`}
          description={
            isOwner
              ? closedToday
                ? 'Sisa hari ini sudah dihitung. Rencana siap disusun.'
                : 'Lebih tepat disusun setelah tutup hari, karena sisa hari ini ikut dihitung.'
              : 'Pemilik yang menetapkan jumlahnya. Rencana akan tampil di sini setelah disetujui.'
          }
          action={actions}
        />
      )}
      {manual && <ManualPlanModal target={next.date} onClose={closeManual} onSaved={reload} />}
    </div>
  );
}
