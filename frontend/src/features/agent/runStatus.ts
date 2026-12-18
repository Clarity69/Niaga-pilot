import type { RunStatus } from '../../lib/types';

export const RUN_STATUS: Record<
  RunStatus,
  { text: string; tone: 'info' | 'accent' | 'success' | 'danger' | 'neutral' }
> = {
  planning: { text: 'Menyusun rencana', tone: 'info' },
  running: { text: 'Berjalan', tone: 'info' },
  awaiting_approval: { text: 'Menunggu persetujuan', tone: 'accent' },
  completed: { text: 'Selesai', tone: 'success' },
  failed: { text: 'Gagal', tone: 'danger' },
  cancelled: { text: 'Dibatalkan', tone: 'neutral' },
};

export const isActive = (s: RunStatus) => s === 'planning' || s === 'running';
