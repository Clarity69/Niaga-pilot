import { useState } from 'react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../lib/api';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Field, Input } from '../ui/Field';
import { Skeleton } from '../ui/Skeleton';
import { useToast } from '../ui/toast-context';

interface Data {
  closed_weekdays: number[];
  plan_deadline: string;
}
// Senin dulu, sesuai kebiasaan; angka 0 = Minggu seperti di database
const DAYS: [number, string][] = [
  [1, 'Sen'],
  [2, 'Sel'],
  [3, 'Rab'],
  [4, 'Kam'],
  [5, 'Jum'],
  [6, 'Sab'],
  [0, 'Min'],
];

/** Hari tutup dan batas jam persetujuan (hanya pemilik; ditegakkan di server). */
export function BusinessSettings() {
  const { data, error, reload } = useApi<{ data: Data }>('/api/settings');
  if (error) return <ErrorBanner message={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-32 w-full" />;
  return <Form initial={data.data} />;
}

function Form({ initial }: { initial: Data }) {
  const toast = useToast();
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setSaving(true);
    setError(null);
    try {
      await api('/api/settings', { method: 'PATCH', body: JSON.stringify(value) });
      toast.show('Pengaturan usaha disimpan.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section
      aria-label="Pengaturan usaha"
      className="flex flex-col gap-4 border-b border-border pb-6"
    >
      <fieldset>
        <legend className="text-sm font-semibold text-ink-900">Hari tutup</legend>
        <p className="mt-0.5 text-sm text-ink-500">
          Dilewati saat mencari hari produksi berikutnya, kecuali ada pesanan.
        </p>
        <div className="mt-2 grid grid-cols-7 gap-1">
          {DAYS.map(([d, label]) => {
            const on = value.closed_weekdays.includes(d);
            return (
              <label
                key={d}
                className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg border text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${on ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-border text-ink-700'}`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={on}
                  onChange={() =>
                    setValue((v) => ({
                      ...v,
                      closed_weekdays: on
                        ? v.closed_weekdays.filter((x) => x !== d)
                        : [...v.closed_weekdays, d],
                    }))
                  }
                />
                {label}
              </label>
            );
          })}
        </div>
      </fieldset>
      <Field
        label="Batas persetujuan rencana (WITA)"
        hint="Rencana yang belum disetujui sampai jam ini pada hari produksi akan kedaluwarsa."
      >
        <Input
          type="time"
          value={value.plan_deadline}
          onChange={(e) => setValue((v) => ({ ...v, plan_deadline: e.target.value }))}
          className="sm:w-40"
        />
      </Field>
      {error && <ErrorBanner message={error} />}
      <div>
        <Button
          loading={saving}
          disabled={!value.plan_deadline || value.closed_weekdays.length > 6}
          onClick={() => void save()}
        >
          Simpan pengaturan usaha
        </Button>
      </div>
    </section>
  );
}
