import { AlertTriangle, Minus, TrendingDown, TrendingUp } from '../../components/icons';
import type { ProductLabel } from '../../lib/types';

// Warna sesuai DESIGN.md: laris hijau, stabil biru, lambat abu, berisiko_habis merah. Selalu ikon + teks.
export const LABEL_META: Record<
  ProductLabel,
  { text: string; className: string; icon: typeof TrendingUp }
> = {
  laris: { text: 'Laris', className: 'bg-success-600/10 text-success-600', icon: TrendingUp },
  stabil: { text: 'Stabil', className: 'bg-info-600/10 text-info-600', icon: Minus },
  lambat: {
    text: 'Lambat laku',
    className: 'bg-canvas text-ink-500 border border-border',
    icon: TrendingDown,
  },
  berisiko_habis: {
    text: 'Berisiko habis',
    className: 'bg-danger-600/10 text-danger-600',
    icon: AlertTriangle,
  },
};
