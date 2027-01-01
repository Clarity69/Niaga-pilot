import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Modal } from '../../components/ui/Modal';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toast-context';
import { useApi } from '../../hooks/useApi';
import { api } from '../../lib/api';
import { formatFullDay } from '../../lib/format';
import type { PlanSuggestion } from '../../lib/types';
import { PlanNotes, PlanTable } from './PlanTable';

/** Pemilik mengisi rencana sendiri. Angka awalnya dari rumus yang sama dengan agent, tanpa AI. */
export function ManualPlanModal({
  target,
  onClose,
  onSaved,
}: {
  target: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const { data, error, reload } = useApi<{ data: PlanSuggestion }>(
    `/api/production/suggestion?target=${target}`,
  );
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const plan = data?.data;
  const blank = plan?.items.some((i) => values[i.product_id] === '');

  async function save() {
    if (!plan) return;
    setSaving(true);
    setFailed(null);
    try {
      await api('/api/production/plans', {
        method: 'POST',
        body: JSON.stringify({
          target_date: target,
          items: plan.items.map((i) => ({
            product_id: i.product_id,
            qty: Number(values[i.product_id] ?? i.suggested_qty),
          })),
        }),
      });
      toast.show('Rencana berlaku. Karyawan bisa melihatnya sekarang.');
      onSaved();
      onClose();
    } catch (e) {
      setFailed((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      size="lg"
      form
      onClose={onClose}
      title={`Rencana ${formatFullDay(target)}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button loading={saving} disabled={!plan || blank} onClick={() => void save()}>
            Tetapkan rencana
          </Button>
        </>
      }
    >
      {error && <ErrorBanner message={error} onRetry={reload} />}
      {!plan && !error && <TableSkeleton />}
      {plan && (
        <div className="flex flex-col gap-4">
          <PlanNotes orders={plan.orders} warnings={plan.warnings} />
          <PlanTable
            items={plan.items}
            values={values}
            onChange={(id, v) => setValues((s) => ({ ...s, [id]: v }))}
            disabled={saving}
          />
          {failed && <ErrorBanner message={failed} />}
        </div>
      )}
    </Modal>
  );
}
