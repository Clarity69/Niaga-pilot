import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
  Ref,
} from 'react';

const control =
  'min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-900 outline-none focus-visible:ring-2 focus-visible:ring-primary-600 disabled:bg-canvas disabled:text-ink-500';

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
}

/** Label + kontrol + petunjuk/error. Label membungkus kontrol agar terhubung otomatis. */
export function Field({ label, hint, error, children, className = '' }: FieldProps) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm font-medium text-ink-900 ${className}`}>
      {label}
      {children}
      {error ? (
        <span className="text-xs font-normal text-danger-600">{error}</span>
      ) : (
        hint && <span className="text-xs font-normal text-ink-500">{hint}</span>
      )}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${control} font-normal ${props.className ?? ''}`} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${control} font-normal ${props.className ?? ''}`} />;
}

export function Textarea(
  props: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> },
) {
  return (
    <textarea
      {...props}
      className={`${control} min-h-20 py-2 font-normal ${props.className ?? ''}`}
    />
  );
}
