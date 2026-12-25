import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Ellipsis } from '../icons';

export interface MenuItem {
  key: string;
  label: ReactNode;
  icon?: ReactNode;
  onSelect: () => void;
  tone?: 'default' | 'danger';
  /** Garis pemisah di atas item ini (mis. memisahkan aksi berisiko). */
  separated?: boolean;
}

/**
 * Menu aksi "⋯" untuk baris tabel: aksi yang jarang dipakai dikumpulkan di sini agar baris
 * tidak penuh ikon tanpa teks. Pola ARIA menu button: panah atas/bawah, Home/End, Enter,
 * Esc mengembalikan fokus ke tombol. Daftar dirender lewat portal agar tidak terpotong tabel.
 */
export function RowMenu({
  label,
  items,
  className = '',
}: {
  /** Label tombol untuk pembaca layar, mis. "Aksi lain untuk Air Mineral". */
  label: string;
  items: MenuItem[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ right: number; top: number; up: boolean } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const close = (focusButton = true) => {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = buttonRef.current?.getBoundingClientRect();
      if (!r) return;
      const up = window.innerHeight - r.bottom < 200 && r.top > 200;
      setPos({ right: window.innerWidth - r.right, top: up ? r.top - 4 : r.bottom + 4, up });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  // Fokus ke item pertama saat menu terbuka.
  useEffect(() => {
    if (open && pos) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!buttonRef.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const nodes = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    const i = nodes.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => nodes[(n + nodes.length) % nodes.length]?.focus();
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(nodes.length - 1);
    else if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') close(false);
    else return;
    if (e.key !== 'Tab') e.preventDefault();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        title="Aksi lain"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={className}
      >
        <Ellipsis size={18} aria-hidden />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKey}
            style={{
              right: pos.right,
              top: pos.top,
              transform: pos.up ? 'translateY(-100%)' : undefined,
            }}
            className="fixed z-[60] min-w-48 rounded-xl border border-border bg-surface p-1 text-sm shadow-lg"
          >
            {items.map((it) => (
              <div key={it.key}>
                {it.separated && <div className="my-1 h-px bg-border" role="separator" />}
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => {
                    close();
                    it.onSelect();
                  }}
                  className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left transition-colors duration-[120ms] hover:bg-well focus-visible:bg-well focus-visible:outline-none active:bg-border ${
                    it.tone === 'danger' ? 'text-danger-600' : 'text-ink-900'
                  }`}
                >
                  {it.icon && (
                    <span className={it.tone === 'danger' ? '' : 'text-ink-500'} aria-hidden>
                      {it.icon}
                    </span>
                  )}
                  {it.label}
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
