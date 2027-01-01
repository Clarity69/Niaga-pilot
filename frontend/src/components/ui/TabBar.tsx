import type { ReactNode } from 'react';

export function TabBar<T extends string>({
  label,
  value,
  onChange,
  tabs,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  tabs: { key: T; label: ReactNode }[];
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="mb-6 flex gap-6 overflow-x-auto border-b border-border"
    >
      {tabs.map((t) => (
        <button
          key={t.key}
          role="tab"
          type="button"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={`-mb-px min-h-11 border-b-2 text-sm font-semibold whitespace-nowrap transition-colors duration-[120ms] ${
            value === t.key
              ? 'border-primary-600 text-ink-900'
              : 'border-transparent text-ink-500 hover:text-ink-900'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
