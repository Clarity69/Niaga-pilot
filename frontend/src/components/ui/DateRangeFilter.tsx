import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarRange, ChevronLeft, ChevronRight, X } from '../icons';
import { BUSINESS_TZ } from '../../lib/format';

/*
 * Filter rentang tanggal: tombol cepat + kalender bulanan berbahasa Indonesia.
 * Struktur (preset di samping kalender rentang) diadaptasi dari "Range Calendar with Presets"
 * (Origin UI, 21st.dev/@originui/components/calendar); kode ditulis ulang tanpa pustaka tambahan.
 * Nilai tetap string "YYYY-MM-DD" (kosong = tanpa batas), sama seperti input tanggal sebelumnya.
 */

export interface DateRange {
  from: string;
  to: string;
}

// ---- Aritmetika tanggal kalender "YYYY-MM-DD" (dihitung di UTC agar tidak bergeser hari) ----
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
};
const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
const addMonths = (iso: string, n: number) => {
  const d = toDate(monthStart(iso));
  d.setUTCMonth(d.getUTCMonth() + n);
  return toIso(d);
};
/** Hari ini menurut zona waktu usaha (WITA). */
const todayIso = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const fmt = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('id-ID', { ...opts, timeZone: 'UTC' });
const dayMonth = fmt({ day: 'numeric', month: 'short' });
const dayMonthYear = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
const monthYear = fmt({ month: 'long', year: 'numeric' });
const fullDate = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function rangeLabel({ from, to }: DateRange): string {
  if (!from && !to) return 'Semua tanggal';
  if (from && to) {
    if (from === to) return dayMonthYear.format(toDate(from));
    const sameYear = from.slice(0, 4) === to.slice(0, 4);
    return `${(sameYear ? dayMonth : dayMonthYear).format(toDate(from))} – ${dayMonthYear.format(toDate(to))}`;
  }
  return from
    ? `Sejak ${dayMonthYear.format(toDate(from))}`
    : `Sampai ${dayMonthYear.format(toDate(to))}`;
}

interface Preset {
  key: string;
  label: string;
  range: (today: string) => DateRange;
}
const PRESETS: Preset[] = [
  { key: 'all', label: 'Semua', range: () => ({ from: '', to: '' }) },
  { key: 'today', label: 'Hari ini', range: (t) => ({ from: t, to: t }) },
  { key: '7', label: '7 hari', range: (t) => ({ from: addDays(t, -6), to: t }) },
  { key: '30', label: '30 hari', range: (t) => ({ from: addDays(t, -29), to: t }) },
  { key: 'month', label: 'Bulan ini', range: (t) => ({ from: monthStart(t), to: t }) },
];

/** 42 sel (6 minggu) untuk bulan yang memuat `month`, minggu dimulai Senin. */
function monthGrid(month: string): string[] {
  const first = toDate(monthStart(month));
  const offset = (first.getUTCDay() + 6) % 7; // Senin = 0
  const start = addDays(monthStart(month), -offset);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

function Calendar({
  value,
  today,
  onPick,
  onCancel,
}: {
  value: DateRange;
  today: string;
  onPick: (r: DateRange) => void;
  onCancel: () => void;
}) {
  // Titik awal yang sudah dipilih, menunggu tanggal akhir.
  const [anchor, setAnchor] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState(value.to || value.from || today);
  const [month, setMonth] = useState(monthStart(focus));
  const gridRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // Pindahkan fokus keyboard ke sel yang aktif.
  useEffect(() => {
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [focus, month]);

  const moveFocus = (iso: string) => {
    const next = iso > today ? today : iso;
    setFocus(next);
    if (next.slice(0, 7) !== month.slice(0, 7)) setMonth(monthStart(next));
  };

  const pick = (iso: string) => {
    if (!anchor) {
      setAnchor(iso);
      return;
    }
    const [from, to] = iso < anchor ? [iso, anchor] : [anchor, iso];
    setAnchor(null);
    onPick({ from, to });
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in step) {
      e.preventDefault();
      moveFocus(addDays(focus, step[e.key]));
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      moveFocus(addMonths(focus, e.key === 'PageUp' ? -1 : 1));
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  // Rentang yang disorot: pilihan yang sedang dibuat (anchor..hover) atau nilai tersimpan.
  const lo = anchor ? (hover && hover < anchor ? hover : anchor) : value.from;
  const hi = anchor ? (hover && hover > anchor ? hover : anchor) : value.to;
  const nextDisabled = addMonths(month, 1) > today;

  return (
    <div role="group" aria-labelledby={titleId} onKeyDown={onKey}>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMonth(addMonths(month, -1))}
          aria-label="Bulan sebelumnya"
          className="flex size-9 items-center justify-center rounded-lg text-ink-500 hover:bg-well hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ChevronLeft size={18} aria-hidden />
        </button>
        <p id={titleId} className="text-sm font-semibold text-ink-900" aria-live="polite">
          {monthYear.format(toDate(month))}
        </p>
        <button
          type="button"
          onClick={() => setMonth(addMonths(month, 1))}
          disabled={nextDisabled}
          aria-label="Bulan berikutnya"
          className="flex size-9 items-center justify-center rounded-lg text-ink-500 hover:bg-well hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>

      <div className="grid grid-cols-7 text-center text-xs text-ink-500" aria-hidden>
        {WEEKDAYS.map((d) => (
          <span key={d} className="py-1">
            {d}
          </span>
        ))}
      </div>
      <div ref={gridRef} className="grid grid-cols-7" onMouseLeave={() => setHover(null)}>
        {monthGrid(month).map((iso, i) => {
          const outside = iso.slice(0, 7) !== month.slice(0, 7);
          const future = iso > today;
          const edge = iso === lo || iso === hi;
          const inside = !!lo && !!hi && iso > lo && iso < hi;
          return (
            <div
              key={iso}
              className={`py-0.5 ${inside ? 'bg-primary-50' : ''} ${
                inside && i % 7 === 0 ? 'rounded-l-lg' : ''
              } ${inside && i % 7 === 6 ? 'rounded-r-lg' : ''} ${
                iso === lo && hi && hi !== lo ? 'rounded-l-lg bg-primary-50' : ''
              } ${iso === hi && lo && hi !== lo ? 'rounded-r-lg bg-primary-50' : ''}`}
            >
              <button
                type="button"
                data-day={iso}
                tabIndex={iso === focus ? 0 : -1}
                disabled={future}
                aria-pressed={edge}
                aria-label={`${fullDate.format(toDate(iso))}${iso === today ? ', hari ini' : ''}`}
                onClick={() => pick(iso)}
                onMouseEnter={() => anchor && setHover(iso)}
                onFocus={() => anchor && setHover(iso)}
                className={`relative mx-auto flex size-10 items-center sm:size-9 justify-center rounded-lg text-sm tabular-nums transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:pointer-events-none disabled:opacity-30 ${
                  edge
                    ? 'bg-primary-600 font-semibold text-on-primary'
                    : outside
                      ? 'text-ink-500/60 hover:bg-well'
                      : 'text-ink-900 hover:bg-well'
                }`}
              >
                {Number(iso.slice(8))}
                {iso === today && !edge && (
                  <span
                    className="absolute bottom-1 left-1/2 h-0.5 w-3 -translate-x-1/2 rounded-full bg-primary-600"
                    aria-hidden
                  />
                )}
              </button>
            </div>
          );
        })}
      </div>
      <p className="mt-2 min-h-5 text-xs text-ink-500" aria-live="polite">
        {anchor
          ? `Mulai ${dayMonthYear.format(toDate(anchor))}. Pilih tanggal akhir.`
          : 'Pilih tanggal awal, lalu tanggal akhir.'}
      </p>
    </div>
  );
}

/** Tombol cepat + tombol rentang yang membuka kalender. */
export function DateRangeFilter({
  value,
  onChange,
}: {
  value: DateRange;
  onChange: (r: DateRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popId = useId();
  const today = todayIso();
  const active = PRESETS.find((p) => {
    const r = p.range(today);
    return r.from === value.from && r.to === value.to;
  });

  // Klik di luar menutup kalender.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div ref={rootRef} className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-ink-900">Tanggal</span>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Rentang cepat" className="flex flex-wrap gap-1">
          {PRESETS.map((p) => {
            const on = active?.key === p.key;
            return (
              <button
                key={p.key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  onChange(p.range(today));
                  setOpen(false);
                }}
                className={`min-h-11 rounded-xl px-3 text-sm font-medium transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  on
                    ? 'bg-primary-600 text-on-primary'
                    : 'bg-canvas text-ink-500 hover:bg-well hover:text-ink-900'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <div className="flex items-center rounded-xl border border-border bg-surface">
            <button
              ref={triggerRef}
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls={popId}
              aria-label={`Pilih rentang tanggal, sekarang: ${rangeLabel(value)}`}
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <CalendarRange size={18} aria-hidden className="text-ink-500" />
              <span className="tabular-nums">{rangeLabel(value)}</span>
            </button>
            {(value.from || value.to) && (
              <button
                type="button"
                onClick={() => onChange({ from: '', to: '' })}
                aria-label="Hapus filter tanggal"
                title="Hapus filter tanggal"
                className="mr-1 flex size-9 items-center justify-center rounded-lg text-ink-500 hover:bg-well hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <X size={16} aria-hidden />
              </button>
            )}
          </div>

          {open && (
            <div
              id={popId}
              role="dialog"
              aria-label="Pilih rentang tanggal"
              className="animate-enter absolute left-0 top-full z-30 mt-2 w-[19.5rem] rounded-2xl sm:w-[18.5rem] border border-border bg-surface p-3 shadow-lg"
            >
              <Calendar
                value={value}
                today={today}
                onCancel={close}
                onPick={(r) => {
                  onChange(r);
                  close();
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
