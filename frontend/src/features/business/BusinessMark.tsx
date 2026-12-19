/**
 * Logo usaha (bila tersedia) untuk sidebar dan halaman lain. Logo Hugo Rumah Arem Arem digambar
 * ulang sebagai vektor dari papan nama toko (dipakai dengan izin pemilik). Warna lewat token
 * --color-brand-* agar ikut mode gelap.
 */
const MARKS: Record<string, () => React.JSX.Element> = {
  'hugo rumah arem arem': HugoMark,
};

/** Menampilkan logo usaha; bila usaha belum punya logo, tampilkan `fallback`. */
export function BusinessMark({
  name,
  className = '',
  fallback = null,
}: {
  name: string;
  className?: string;
  fallback?: React.ReactNode;
}) {
  const Mark = MARKS[name.trim().toLowerCase()];
  if (!Mark) return fallback;
  return (
    <span role="img" aria-label={name} className={`block ${className}`}>
      <Mark />
    </span>
  );
}

function HugoMark() {
  return (
    <svg viewBox="0 -5 140 59" className="h-auto w-full" aria-hidden focusable="false">
      <text
        x="2"
        y="36"
        textLength="112"
        lengthAdjust="spacingAndGlyphs"
        fontFamily="var(--font-brand)"
        fontWeight="700"
        fontSize="34"
        fill="var(--color-brand-green)"
      >
        HUGO
      </text>
      <g transform="translate(99 -5) scale(0.95)">
        <path d="M0 13 C4 4 13 0 24 0 C21 8 13 14 2 14 Z" fill="var(--color-brand-green)" />
        <path
          d="M8 9.6 C11.5 7.4 14.5 6 18 4.8"
          stroke="var(--color-canvas)"
          strokeWidth="1.4"
          strokeLinecap="round"
          fill="none"
        />
      </g>
      <text
        x="58"
        y="51"
        textAnchor="middle"
        fontFamily="var(--font-brand)"
        fontWeight="700"
        fontSize="9"
        letterSpacing="2.2"
        fill="var(--color-brand-gold)"
      >
        RUMAH ◆ AREM
      </text>
    </svg>
  );
}
