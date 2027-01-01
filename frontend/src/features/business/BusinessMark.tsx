import { useMode } from '../../theme/useMode';

/**
 * Logo usaha (bila tersedia) untuk sidebar dan halaman lain. File logo disimpan di public/brand,
 * dengan versi terpisah untuk mode gelap.
 */
const LOGOS: Record<string, { light: string; dark: string; width: number; height: number }> = {};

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
