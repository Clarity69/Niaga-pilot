import { CheckCircle2, Hand, Loader2, Lock, XCircle } from '../../components/icons';
import { useState } from 'react';
import { useAuth } from '../../auth/useAuth';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Field';
import { Term } from '../../components/ui/Term';
import { useToast } from '../../components/ui/toast-context';
import { api, ApiError } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { PendingAction } from '../../lib/types';
import { ActionDetails, ActionTitle } from './ActionDetails';
import { resultText } from './actionResult';
import { ACTION_META } from './actionMeta';
import { usePending } from './pending-context';

const STATUS = {
  pending: {
    text: 'Menunggu persetujuan',
    tone: 'accent',
    icon: Hand,
    ring: 'border-accent-500 ring-2 ring-accent-500/20',
  },
  approved: { text: 'Sedang dijalankan', tone: 'info', icon: Loader2, ring: 'border-info-600' },
  executed: {
    text: 'Disetujui & dijalankan',
    tone: 'success',
    icon: CheckCircle2,
    ring: 'border-success-600/50',
  },
  rejected: { text: 'Ditolak', tone: 'danger', icon: XCircle, ring: 'border-danger-600/50' },
  failed: {
    text: 'Disetujui, gagal dijalankan',
    tone: 'danger',
    icon: XCircle,
    ring: 'border-danger-600/50',
  },
} as const;

/**
 * Kartu persetujuan aksi kritis (DESIGN.md §6) — elemen paling menonjol di layar.
 * Menyetujui/menolak memanggil Express (approval gate ditegakkan di server, bukan di UI).
 */
export function ApprovalCard({
  action,
  onDecided,
  showInstruction = false,
}: {
  action: PendingAction;
  onDecided?: () => void;
  showInstruction?: boolean;
}) {
  const { isOwner } = useAuth();
  const toast = useToast();
  const pending = usePending();
  const meta = ACTION_META[action.action_type];
  const st = STATUS[action.status];
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const noteOk = note.trim().length >= 5;

  async function decide(kind: 'approve' | 'reject') {
    setBusy(kind);
    try {
      await api(`/api/approvals/${action.id}/${kind}`, {
        method: 'POST',
        body: JSON.stringify(kind === 'reject' ? { note: note.trim() } : {}),
      });
      toast.show(
        kind === 'approve'
          ? 'Disetujui dan dijalankan.'
          : 'Ditolak. Agent akan menyusun ulang rencananya.',
      );
      setRejecting(false);
    } catch (e) {
      // 422 = disetujui tetapi eksekusi gagal (status tetap tercatat); 409 = sudah diputuskan
      toast.show(
        (e as Error).message,
        e instanceof ApiError && e.status === 409 ? 'info' : 'error',
      );
    } finally {
      setBusy(null);
      pending.refresh();
      onDecided?.();
    }
  }

  const decidedInfo = action.status !== 'pending' && action.decided_at && (
    <p className="text-xs text-ink-500">
      {action.status === 'rejected' ? 'Ditolak' : 'Disetujui'} oleh{' '}
      {action.decided_by_name ?? 'pemilik'}, {formatDateTime(action.decided_at)}
    </p>
  );
  const result = resultText(action);

  return (
    <article
      className={`animate-enter rounded-2xl border bg-surface p-5 ${st.ring}`}
      aria-label={`${meta.badge}: ${st.text}`}
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Badge tone={st.tone}>
          <st.icon
            size={14}
            className={action.status === 'approved' ? 'animate-spin' : ''}
            aria-hidden
          />{' '}
          {st.text}
        </Badge>
        <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-xs font-semibold text-ink-900">
          <meta.icon size={13} aria-hidden /> {meta.badge}
        </span>
      </header>

      <h3 className="mb-3 font-semibold text-ink-900">
        <ActionTitle action={action} />
      </h3>
      {showInstruction && action.instruction && (
        <p className="mb-3 text-xs text-ink-500">Dari instruksi: “{action.instruction}”</p>
      )}
      <ActionDetails action={action} />

      <div className="mt-4">
        <p className="text-sm font-semibold text-ink-700">
          Alasan <Term>agent</Term>
        </p>
        <blockquote className="mt-1 border-l-4 border-accent-500 pl-3 text-sm text-ink-900">
          “{action.reason_from_agent}”
        </blockquote>
      </div>

      {action.status === 'pending' ? (
        <>
          <p className="mt-4 rounded-xl bg-canvas px-3 py-2 text-sm text-ink-900">
            <strong>Dampak:</strong> {meta.impact}
          </p>
          {rejecting && (
            <div className="mt-4">
              <label
                htmlFor={`note-${action.id}`}
                className="mb-1 block text-sm font-medium text-ink-900"
              >
                Alasan penolakan <span className="text-danger-600">*</span>
              </label>
              <Textarea
                id={`note-${action.id}`}
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Budget maksimal Rp500.000"
                maxLength={500}
                autoFocus
              />
              <p className="mt-1 text-xs text-ink-500">
                Minimal 5 karakter. Agent akan menyusun ulang rencana sesuai alasan ini.
              </p>
            </div>
          )}
          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {rejecting ? (
              <>
                <Button variant="ghost" onClick={() => setRejecting(false)} disabled={!!busy}>
                  Batal
                </Button>
                <Button
                  variant="danger-outline"
                  onClick={() => void decide('reject')}
                  loading={busy === 'reject'}
                  disabled={!noteOk || !!busy}
                >
                  Kirim penolakan
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="danger-outline"
                  onClick={() => setRejecting(true)}
                  disabled={!isOwner || !!busy}
                >
                  Tolak & beri alasan
                </Button>
                <Button
                  onClick={() => void decide('approve')}
                  loading={busy === 'approve'}
                  disabled={!isOwner || !!busy}
                >
                  {meta.approveLabel}
                </Button>
              </>
            )}
          </div>
          {!isOwner && (
            <p className="mt-2 flex items-center justify-end gap-1 text-xs text-ink-500">
              <Lock size={12} aria-hidden /> Hanya pemilik usaha yang dapat menyetujui.
            </p>
          )}
        </>
      ) : (
        <div className="mt-4 space-y-1 border-t border-border pt-3">
          {decidedInfo}
          {action.status === 'rejected' && action.decision_note && (
            <p className="text-sm text-ink-900">Alasan: “{action.decision_note}”</p>
          )}
          {result && (
            <p
              className={`text-sm ${action.status === 'failed' ? 'text-danger-600' : 'text-ink-900'}`}
            >
              {result}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
