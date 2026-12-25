import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';

/**
 * Konfirmasi aksi berisiko, pengganti `window.confirm` bawaan browser. Tombol aksi menyebut
 * aksinya ("Hapus pelanggan", bukan "OK"); fokus awal jatuh di "Batal" agar Enter tidak
 * langsung menghapus. Dialog tetap terbuka (tombol memuat) sampai aksi selesai.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: ReactNode;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  // onClose stabil: Modal memasang ulang fokus setiap kali fungsi onClose berganti.
  const latest = useRef({ busy, onClose });
  useEffect(() => {
    latest.current = { busy, onClose };
  }, [busy, onClose]);
  const close = useCallback(() => {
    if (!latest.current.busy) latest.current.onClose();
  }, []);
  const run = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={busy}>
            Batal
          </Button>
          <Button variant="danger-outline" loading={busy} onClick={() => void run()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm text-ink-700">{children}</div>
    </Modal>
  );
}
