import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

// Empty state: ikon sederhana + kalimat + aksi opsional (DESIGN.md §7).
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-surface px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-primary-50 p-3 text-primary-600">
        <Icon size={24} aria-hidden />
      </div>
      <p className="font-semibold text-ink-900">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-ink-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
