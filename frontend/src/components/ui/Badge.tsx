import type { ReactNode } from 'react';

type Tone = 'primary' | 'accent' | 'success' | 'danger' | 'info' | 'neutral';

const tones: Record<Tone, string> = {
  primary: 'bg-primary-50 text-primary-700',
  accent: 'bg-accent-500/15 text-accent-700',
  success: 'bg-success-600/10 text-success-600',
  danger: 'bg-danger-600/10 text-danger-600',
  info: 'bg-info-600/10 text-info-600',
  neutral: 'bg-canvas text-ink-500 border border-border',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
