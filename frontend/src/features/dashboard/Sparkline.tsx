import { useId } from 'react';

/**
 * Grafik mini di dalam sel KPI, diadaptasi dari varian "sparkline" StatCards BoardUI:
 * garis dengan arsiran memudar dan titik di nilai terakhir. Warna mengikuti `currentColor`.
 * Hanya hiasan tren; angkanya sudah tertulis di sel.
 */
export function Sparkline({ series, className = '' }: { series: number[]; className?: string }) {
  const fade = useId();
  const low = Math.min(...series);
  const high = Math.max(...series);
  const points = series.map((value, i) => ({
    x: (i / (series.length - 1)) * 100,
    y: high === low ? 20 : 4 + (1 - (value - low) / (high - low)) * 32,
  }));
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y.toFixed(2)}`).join(' ');
  const last = points[points.length - 1];

  return (
    <div aria-hidden className={`relative mt-2 h-10 w-full ${className}`}>
      <svg
        viewBox="0 0 100 40"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible"
      >
        <defs>
          <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.2" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line} L100 40 L0 40 Z`} fill={`url(#${fade})`} />
        <path
          d={line}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current"
        style={{ left: `${last.x}%`, top: `${(last.y / 40) * 100}%` }}
      />
    </div>
  );
}
