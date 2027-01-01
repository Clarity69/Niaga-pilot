import type { ReactNode } from 'react';
import { AlertTriangle, Info } from '../icons';

/** Pemberitahuan yang perlu dibaca tetapi bukan error. */
export function Notice({
  tone = 'info',
  children,
  action,
}: {
  tone?: 'info' | 'warning';
  children: ReactNode;
  action?: ReactNode;
}) {
  const Icon = tone === 'warning' ? AlertTriangle : Info;
  return (
    <div
      className={`flex flex-wrap items-center gap-3 rounded-2xl border p-4 text-sm text-ink-900 ${
        tone === 'warning' ? 'border-accent-500 bg-accent-500/10' : 'border-border bg-well'
      }`}
    >
      <Icon
        size={18}
        aria-hidden
        className={`shrink-0 ${tone === 'warning' ? 'text-accent-700' : 'text-primary-600'}`}
      />
      <div className="min-w-0 flex-1 basis-56">{children}</div>
      {action}
    </div>
  );
}
