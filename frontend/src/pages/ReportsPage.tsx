import { Bot, FileSpreadsheet, FileText, Plus, User } from '../components/icons';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Select } from '../components/ui/Field';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { Term } from '../components/ui/Term';
import { useToast } from '../components/ui/toast-context';
import { downloadReport } from '../features/reports/download';
import { useApi } from '../hooks/useApi';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { ReportFile } from '../lib/types';

type Group = {
  key: string;
  title: string;
  created_at: string;
  run_id: string | null;
  instruction: string | null;
  files: ReportFile[];
};

/** Satu laporan = PDF + CSV yang dibuat bersamaan (path sama, beda ekstensi). */
function group(rows: ReportFile[]): Group[] {
  const map = new Map<string, Group>();
  for (const r of rows) {
    const key = r.file_path.replace(/\.(pdf|csv)$/, '');
    const g = map.get(key) ?? {
      key,
      title: r.title,
      created_at: r.created_at,
      run_id: r.run_id,
      instruction: r.instruction,
      files: [],
    };
    g.files.push(r);
    map.set(key, g);
  }
  return [...map.values()].map((g) => ({
    ...g,
    files: g.files.sort((a) => (a.format === 'pdf' ? -1 : 1)),
  }));
}

export default function ReportsPage() {
  const toast = useToast();
  const list = useApi<{ data: ReportFile[] }>('/api/reports');
  const [days, setDays] = useState('7');
  const [creating, setCreating] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const groups = useMemo(() => group(list.data?.data ?? []), [list.data]);

  async function create() {
    setCreating(true);
    try {
      await api('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ period_days: Number(days) }),
      });
      toast.show('Laporan dibuat. File PDF dan CSV siap diunduh.', 'success');
      list.reload();
    } catch (e) {
      toast.show((e as Error).message, 'error');
    } finally {
      setCreating(false);
    }
  }

  async function download(id: string) {
    setDownloading(id);
    try {
      await downloadReport(id);
    } catch (e) {
      toast.show((e as Error).message, 'error');
    } finally {
      setDownloading(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Laporan"
        description={
          <>
            Laporan penjualan & stok dalam PDF (siap dibagikan) dan CSV (untuk diolah di Excel).
            Dibuat oleh <Term>agent</Term> atau langsung dari sini.
          </>
        }
        actions={
          <div className="flex items-end gap-2">
            <label className="text-sm">
              <span className="sr-only">Periode laporan</span>
              <Select
                value={days}
                onChange={(e) => setDays(e.target.value)}
                aria-label="Periode laporan"
                className="w-44"
              >
                <option value="7">7 hari terakhir</option>
                <option value="30">30 hari terakhir</option>
                <option value="90">90 hari terakhir</option>
              </Select>
            </label>
            <Button
              icon={<Plus size={16} aria-hidden />}
              loading={creating}
              onClick={() => void create()}
            >
              Buat laporan
            </Button>
          </div>
        }
      />

      {list.error && <ErrorBanner message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
      {list.data && groups.length === 0 && (
        <EmptyState
          icon={FileText}
          title="Belum ada laporan"
          description={
            <>
              Klik "Buat laporan", atau minta <Term>agent</Term>: "Buatkan laporan penjualan
              mingguan."
            </>
          }
        />
      )}
      {groups.length > 0 && (
        <ul className="space-y-3">
          {groups.map((g) => (
            <li key={g.key}>
              <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                  <FileText size={22} aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink-900">{g.title}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                    <span>{formatDateTime(g.created_at)}</span>
                    {g.run_id ? (
                      <Badge tone="primary">
                        <Bot size={12} aria-hidden />{' '}
                        <span>
                          Dibuat <Term>agent</Term>
                        </span>
                      </Badge>
                    ) : (
                      <Badge tone="neutral">
                        <User size={12} aria-hidden /> Dibuat pengguna
                      </Badge>
                    )}
                  </p>
                  {g.instruction && g.run_id && (
                    <Link
                      to={`/agent?run=${g.run_id}`}
                      className="mt-1 block truncate text-xs text-primary-600 hover:underline"
                    >
                      Dari instruksi: “{g.instruction}”
                    </Link>
                  )}
                </div>
                <div className="flex gap-2">
                  {g.files.map((f) => (
                    <Button
                      key={f.id}
                      variant="outline"
                      icon={
                        f.format === 'pdf' ? (
                          <FileText size={16} aria-hidden />
                        ) : (
                          <FileSpreadsheet size={16} aria-hidden />
                        )
                      }
                      loading={downloading === f.id}
                      onClick={() => void download(f.id)}
                      aria-label={`Unduh ${f.format.toUpperCase()}: ${g.title}`}
                    >
                      {f.format.toUpperCase()}
                    </Button>
                  ))}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
