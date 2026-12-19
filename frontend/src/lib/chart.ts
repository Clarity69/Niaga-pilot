// Warna grafik dibaca dari token CSS (index.css), sehingga ikut berganti saat mode gelap.
// Recharts butuh nilai warna langsung, jadi komponen memakai useChartColors().
import { useMemo } from 'react';
import { useMode } from '../theme/useMode';

const css = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function useChartColors() {
  const mode = useMode();
  return useMemo(() => {
    void mode; // dibaca ulang setiap mode berganti
    const series = [1, 2, 3, 4, 5, 6].map((i) => css(`--color-chart-${i}`));
    const c = {
      primary: css('--color-chart-1'),
      accent: css('--color-chart-2'),
      danger: css('--color-danger-600'),
      ink900: css('--color-ink-900'),
      ink500: css('--color-ink-500'),
      border: css('--color-border'),
      surface: css('--color-surface'),
      series,
    };
    return {
      ...c,
      axisProps: { stroke: c.ink500, fontSize: 12, tickLine: false, axisLine: false } as const,
      tooltipStyle: {
        contentStyle: {
          borderRadius: 12,
          border: `1px solid ${c.border}`,
          background: c.surface,
          color: c.ink900,
          fontSize: 13,
          fontFamily: 'inherit',
        },
        labelStyle: { color: c.ink900, fontWeight: 600 },
        itemStyle: { color: c.ink900 },
      } as const,
    };
  }, [mode]);
}

/** Baca satu token warna saat ini (untuk kode di luar render, mis. Leaflet). */
export const tokenColor = (name: string) => css(name);
