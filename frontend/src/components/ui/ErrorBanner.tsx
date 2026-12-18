import { AlertTriangle, RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';

// Banner error merah dengan pesan manusiawi + "Coba lagi" (DESIGN.md §7). Error tidak disembunyikan.
export function ErrorBanner({ message, onRetry }: { message: ReactNode; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-2xl border border-danger-600/30 bg-danger-600/5 p-4 text-sm text-danger-600"
    >
      <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="flex-1">{message}</div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1 font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-600"
        >
          <RotateCw size={14} aria-hidden /> Coba lagi
        </button>
      )}
    </div>
  );
}
