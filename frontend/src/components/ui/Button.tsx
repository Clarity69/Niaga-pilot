import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'outline' | 'danger-outline' | 'ghost';

const variants: Record<Variant, string> = {
  primary: 'bg-primary-600 text-on-primary hover:bg-primary-700 active:bg-primary-900',
  outline: 'border border-border bg-surface text-ink-900 hover:border-ink-500 active:bg-well',
  'danger-outline':
    'border border-danger-600 text-danger-600 hover:bg-danger-600/5 active:bg-danger-600/10',
  ghost: 'text-ink-500 hover:bg-well hover:text-ink-900 active:bg-border',
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  loading?: boolean;
  icon?: ReactNode;
}

// Tombol standar (DESIGN.md: rounded-xl, spinner hanya untuk tombol, target sentuh ≥44px).
export function Button({
  variant = 'primary',
  loading,
  icon,
  children,
  className = '',
  disabled,
  ...rest
}: Props) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition-[color,background-color,border-color] duration-[120ms] disabled:cursor-not-allowed disabled:opacity-55 ${variants[variant]} ${className}`}
    >
      {loading ? <Loader2 className="animate-spin" size={18} aria-hidden /> : icon}
      {children}
    </button>
  );
}
