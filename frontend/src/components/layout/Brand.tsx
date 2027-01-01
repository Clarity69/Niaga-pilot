/** Tanda daun NiagaPilot. Hiasan; nama aplikasinya selalu tertulis di sebelahnya. */
export function LeafMark({ size = 20, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      <path d="M3.5 20.5C3.5 10 10 3.5 20.5 3.5 20.5 14 14 20.5 3.5 20.5Z" fill="currentColor" />
      <path
        d="M3.5 20.5 14.5 9.5"
        className="stroke-surface"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/** Nama serif dengan baris kecil cokelat di bawahnya: susunan yang sama di sidebar dan halaman masuk. */
export function Lockup({
  name,
  line,
  size = 'md',
}: {
  name: string;
  line?: string[];
  size?: 'md' | 'lg';
}) {
  return (
    <div className="min-w-0">
      <p
        className={`flex items-center gap-1.5 font-display font-semibold text-primary-600 ${size === 'lg' ? 'text-3xl' : 'text-lg leading-tight'}`}
      >
        <span className="min-w-0 break-words">{name}</span>
        <LeafMark size={size === 'lg' ? 22 : 15} className="self-start" />
      </p>
      {line && (
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs font-medium text-accent-700">
          {line.map((t, i) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              {i > 0 && <span aria-hidden className="size-1 rotate-45 bg-accent-500" />}
              {t}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
