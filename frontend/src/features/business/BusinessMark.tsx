/**
 * Logo usaha (bila tersedia) untuk sidebar dan halaman lain. File logo resmi dari pemilik usaha
 * (dipakai dengan izin) ada di public/brand. Di mode gelap logo diletakkan di atas pelat terang
 * agar warna aslinya tetap terbaca, tanpa mewarnai ulang gambar.
 */
const LOGOS: Record<string, { src: string; width: number; height: number }> = {
  'hugo rumah arem arem': { src: '/brand/hugo-logo.png', width: 480, height: 174 },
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
  const logo = LOGOS[name.trim().toLowerCase()];
  if (!logo) return fallback;
  return (
    <span className={`block rounded-lg bg-brand-plate ${className}`}>
      <img
        src={logo.src}
        width={logo.width}
        height={logo.height}
        alt={name}
        className="block h-auto w-full"
        decoding="async"
      />
    </span>
  );
}
