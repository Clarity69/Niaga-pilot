import { X } from '../icons';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg';
  /** Dialog berisi isian: sentuhan di luar dialog tidak menutupnya, supaya ketikan tidak hilang. */
  form?: boolean;
}

/**
 * Dialog modal (DESIGN.md: shadow-lg hanya untuk modal). Esc & klik latar menutup,
 * fokus dipindah ke dalam dialog dan dikembalikan saat ditutup.
 */
export function Modal({ open, onClose, title, children, footer, size = 'md', form }: Props) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  // onClose lewat ref: induk yang dirender ulang tidak boleh memindahkan fokus saat orang sedang mengetik
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const first = panelRef.current?.querySelector<HTMLElement>(
      'input, select, textarea, button:not([data-close])',
    );
    (first ?? panelRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) return close.current();
      // Tab berputar di dalam dialog, tidak lari ke halaman di belakangnya
      const panel = panelRef.current;
      if (e.key !== 'Tab' || !panel) return;
      const stops = [
        ...panel.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]',
        ),
      ].filter((el) => el.offsetParent !== null);
      if (!stops.length) return;
      const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
      const inside = panel.contains(document.activeElement);
      if (document.activeElement === edge || !inside) {
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
      }
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previouslyFocused?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="absolute inset-0 bg-scrim/50"
        onClick={form ? undefined : onClose}
        aria-hidden
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`relative flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-surface shadow-lg outline-none sm:rounded-2xl ${size === 'lg' ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-ink-900">
            {title}
          </h2>
          <button
            type="button"
            data-close
            onClick={onClose}
            aria-label="Tutup"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-ink-500 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-col-reverse gap-2 border-t border-border px-5 py-4 sm:flex-row sm:justify-end">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
