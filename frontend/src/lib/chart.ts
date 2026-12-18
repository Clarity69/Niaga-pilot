// Warna grafik dari DESIGN.md §2 (urutan tetap). Recharts butuh nilai warna langsung,
// jadi token disalin di satu tempat ini saja — komponen tidak menulis hex sendiri.
export const CHART_COLORS = ['#0F766E', '#F59E0B', '#2563EB', '#DB2777', '#7C3AED', '#64748B'];

export const COLORS = {
  primary: '#0F766E',
  accent: '#F59E0B',
  danger: '#DC2626',
  ink500: '#64748B',
  border: '#E2E8F0',
};

export const axisProps = {
  stroke: COLORS.ink500,
  fontSize: 12,
  tickLine: false,
  axisLine: false,
} as const;

export const tooltipStyle = {
  contentStyle: {
    borderRadius: 12,
    border: `1px solid ${COLORS.border}`,
    fontSize: 13,
    fontFamily: 'inherit',
  },
  labelStyle: { color: '#0F172A', fontWeight: 600 },
} as const;
