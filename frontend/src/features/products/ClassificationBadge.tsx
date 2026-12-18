import { useEffect, useId, useRef, useState } from 'react';
import type { ProductClassification } from '../../lib/types';
import { LABEL_META } from './classificationMeta';

/** Badge klasifikasi model; klik/Enter menampilkan alasan berbasis angka + tingkat keyakinan. */
export function ClassificationBadge({ c }: { c: ProductClassification }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const meta = LABEL_META[c.label];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        className={`inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 ${meta.className}`}
      >
        <meta.icon size={12} aria-hidden />
        {meta.text}
      </button>
      {open && (
        <div
          id={id}
          role="status"
          className="absolute left-0 top-full z-20 mt-2 w-64 rounded-xl border border-border bg-surface p-3 text-xs text-ink-900 shadow-lg"
        >
          <p>{c.reason}</p>
          <p className="mt-2 text-ink-500">
            Keyakinan model {Math.round(c.confidence * 100)}% · berdasarkan penjualan 30 hari
            terakhir
          </p>
        </div>
      )}
    </div>
  );
}
