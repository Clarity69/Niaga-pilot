import type { InputHTMLAttributes } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  /** Teks apa adanya; '' berarti belum diisi (berbeda dari 0). */
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
}

/** Isian jumlah bulat: hanya angka, papan angka di ponsel, isi lama terpilih saat disentuh. */
export function QtyInput({ value, onChange, invalid, className = '', ...rest }: Props) {
  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={value}
      aria-invalid={invalid || undefined}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 5))}
      className={`min-h-11 w-20 rounded-xl border bg-surface px-2 text-right text-base font-semibold tabular-nums text-ink-900 outline-none focus-visible:ring-2 focus-visible:ring-primary-600 disabled:bg-canvas disabled:text-ink-500 ${invalid ? 'border-danger-600' : 'border-border'} ${className}`}
    />
  );
}
