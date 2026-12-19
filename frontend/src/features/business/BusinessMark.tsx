import { useMode } from '../../theme/useMode';

/**
 * Logo usaha (bila tersedia) untuk sidebar dan halaman lain. File logo resmi dari pemilik usaha
 * (dipakai dengan izin) ada di public/brand sebagai WebP. Mode gelap memakai versi dengan hijau
 * yang lebih terang (file terpisah, bukan filter CSS) agar tetap terbaca di latar gelap.
 */
const LOGOS: Record<string, { light: string; dark: string; width: number; height: number }> = {
  'hugo rumah arem arem': {
    light: '/brand/hugo-logo.webp',
    dark: '/brand/hugo-logo-dark.webp',
    width: 480,
    height: 174,
  },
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
  const mode = useMode();
  const logo = LOGOS[name.trim().toLowerCase()];
  if (!logo) return fallback;
  return (
    <img
      src={mode === 'dark' ? logo.dark : logo.light}
      width={logo.width}
      height={logo.height}
      alt={name}
      className={`block h-auto ${className}`}
      decoding="async"
    />
  );
}
