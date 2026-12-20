import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from '../icons';

/*
 * Dropdown pengganti <select> bawaan browser, dengan API yang sama: `value`, `onChange(e)` yang
 * membaca `e.target.value`, dan anak <option>. Pola ARIA "select-only combobox":
 * fokus tetap di tombol, opsi aktif lewat aria-activedescendant.
 * Rupa (tombol + chevron, daftar melayang dengan centang) mengikuti Select (Geist) dan
 * Dropdown Menu (Origin UI) di 21st.dev; kode ditulis ulang dengan token DESIGN.md.
 * Daftar dirender lewat portal agar tidak terpotong oleh modal yang bisa digulir.
 */

interface Opt {
  value: string;
  label: string;
  disabled: boolean;
}

export interface SelectProps {
  value?: string | number;
  onChange?: (e: { target: { value: string } }) => void;
  children?: ReactNode;
  disabled?: boolean;
  className?: string;
  id?: string;
  'aria-label'?: string;
}

/** Teks polos dari isi <option> (mis. `{s.name}{' (lokal)'}`). */
function textOf(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

function optionsOf(children: ReactNode): Opt[] {
  const out: Opt[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const el = child as ReactElement<{
      value?: string | number;
      children?: ReactNode;
      disabled?: boolean;
    }>;
    if (el.type !== 'option') return;
    const label = textOf(el.props.children);
    out.push({
      value: el.props.value !== undefined ? String(el.props.value) : label,
      label,
      disabled: !!el.props.disabled,
    });
  });
  return out;
}

export function Select({
  value,
  onChange,
  children,
  disabled,
  className = '',
  id,
  'aria-label': ariaLabel,
}: SelectProps) {
  const options = optionsOf(children);
  const current = String(value ?? '');
  const selectedIdx = options.findIndex((o) => o.value === current);
  const selected = options[selectedIdx];

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{
    left: number;
    top: number;
    width: number;
    up: boolean;
    maxHeight: number;
  } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const baseId = useId();
  const listId = `${baseId}-list`;
  const optId = (i: number) => `${baseId}-opt-${i}`;

  const enabled = (i: number) => i >= 0 && i < options.length && !options[i].disabled;
  const step = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < options.length; i += dir) if (enabled(i)) return i;
    return from;
  };

  const openList = (at = selectedIdx >= 0 ? selectedIdx : step(-1, 1)) => {
    if (disabled || options.length === 0) return;
    setActive(at);
    setOpen(true);
  };
  const choose = (i: number) => {
    if (!enabled(i)) return;
    setOpen(false);
    if (options[i].value !== current) onChange?.({ target: { value: options[i].value } });
  };

  // Posisi daftar: di bawah tombol, atau di atas bila ruang bawah tidak cukup.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = buttonRef.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom;
      const up = below < 240 && r.top > below;
      const room = (up ? r.top : below) - 12;
      setPos({
        left: r.left,
        top: up ? r.top - 4 : r.bottom + 4,
        width: r.width,
        up,
        maxHeight: Math.max(120, Math.min(288, room)),
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  // Klik di luar menutup daftar.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!buttonRef.current?.contains(t) && !listRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // Opsi aktif selalu terlihat di daftar yang digulir.
  useEffect(() => {
    if (open) document.getElementById(optId(active))?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active]);

  /** Ketik huruf untuk melompat ke opsi yang diawali teks itu (seperti <select> asli). */
  const typeahead = (ch: string) => {
    const now = Date.now();
    const t = typed.current;
    t.text = now - t.at > 600 ? ch : t.text + ch;
    t.at = now;
    const q = t.text.toLowerCase();
    const start = open ? active : selectedIdx;
    const order = options.map((_, k) => (start + 1 + k) % options.length);
    const hit = order.find((i) => enabled(i) && options[i].label.toLowerCase().startsWith(q));
    if (hit === undefined) return;
    if (open) setActive(hit);
    else choose(hit);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openList();
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        typeahead(e.key);
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActive((a) => step(a, 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActive((a) => step(a, -1));
        break;
      case 'Home':
        e.preventDefault();
        setActive(step(-1, 1));
        break;
      case 'End':
        e.preventDefault();
        setActive(step(options.length, -1));
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        choose(active);
        break;
      case 'Escape':
        // Jangan sampai Esc ikut menutup modal di belakangnya.
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        break;
      case 'Tab':
        setOpen(false);
        break;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) typeahead(e.key);
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? optId(active) : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 text-left text-sm font-normal text-ink-900 transition-colors duration-[120ms] hover:border-ink-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:bg-canvas disabled:text-ink-500 ${
          open ? 'ring-2 ring-focus' : ''
        } ${className}`}
      >
        <span className={`min-w-0 truncate ${selected ? '' : 'text-ink-500'}`}>
          {selected?.label ?? options[0]?.label ?? ''}
        </span>
        <ChevronDown
          size={16}
          aria-hidden
          className={`shrink-0 text-ink-500 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open &&
        pos &&
        createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            tabIndex={-1}
            style={{
              left: pos.left,
              top: pos.top,
              minWidth: pos.width,
              maxHeight: pos.maxHeight,
              transform: pos.up ? 'translateY(-100%)' : undefined,
            }}
            className="fixed z-[60] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-border bg-surface p-1 text-sm shadow-lg"
          >
            {options.map((o, i) => {
              const isSelected = i === selectedIdx;
              return (
                <li
                  key={`${o.value}-${i}`}
                  id={optId(i)}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={o.disabled || undefined}
                  onMouseDown={(e) => e.preventDefault()} // fokus tetap di tombol
                  onMouseEnter={() => enabled(i) && setActive(i)}
                  onClick={() => {
                    choose(i);
                    buttonRef.current?.focus();
                  }}
                  className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 ${
                    o.disabled
                      ? 'cursor-not-allowed text-ink-500/60'
                      : i === active
                        ? 'bg-well text-ink-900'
                        : 'text-ink-900'
                  } ${isSelected ? 'font-semibold' : ''}`}
                >
                  <Check
                    size={16}
                    aria-hidden
                    className={`shrink-0 text-primary-600 ${isSelected ? '' : 'invisible'}`}
                  />
                  <span className="min-w-0">{o.label}</span>
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </>
  );
}
