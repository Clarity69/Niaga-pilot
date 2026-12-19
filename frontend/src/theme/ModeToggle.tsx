import { Moon, Sun } from '../components/icons';
import { setMode } from './mode';
import { useMode } from './useMode';

/** Tombol beralih mode terang/gelap. Pilihan disimpan di perangkat ini. */
export function ModeToggle({ className = '' }: { className?: string }) {
  const mode = useMode();
  const dark = mode === 'dark';
  return (
    <button
      type="button"
      onClick={() => setMode(dark ? 'light' : 'dark')}
      aria-pressed={dark}
      aria-label="Mode gelap"
      title={dark ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}
      className={`flex min-h-11 min-w-11 items-center justify-center rounded-xl text-ink-500 transition-colors duration-[120ms] hover:bg-well hover:text-ink-900 ${className}`}
    >
      {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
    </button>
  );
}
