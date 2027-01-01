import { Term } from '../components/ui/Term';
import type { PaymentMethod, Channel, MovementType, PoStatus } from './types';

export const CHANNEL_LABEL: Record<Channel, React.ReactNode> = {
  offline: 'Toko (langsung)',
  whatsapp: <Term>WhatsApp</Term>,
  online: <Term>Online</Term>,
};

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cash: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer',
};

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  in: 'Masuk',
  out: 'Keluar',
  adjust: 'Koreksi',
};

export const PO_STATUS: Record<
  PoStatus,
  { label: React.ReactNode; tone: 'neutral' | 'accent' | 'success' | 'danger' | 'info' }
> = {
  draft: { label: <Term>Draft</Term>, tone: 'neutral' },
  pending_approval: { label: 'Menunggu persetujuan', tone: 'accent' },
  sent: { label: 'Terkirim', tone: 'info' },
  rejected: { label: 'Ditolak', tone: 'danger' },
  received: { label: 'Diterima', tone: 'success' },
};
