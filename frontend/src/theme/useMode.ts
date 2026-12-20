import { useSyncExternalStore } from 'react';
import { modeChoice, resolvedMode, subscribeMode, type Mode, type ModeChoice } from './mode';

/** Mode yang sedang berlaku (pilihan pengguna atau sistem). */
export function useMode(): Mode {
  return useSyncExternalStore(subscribeMode, resolvedMode, () => 'light');
}

/** Pilihan mode yang tersimpan ('light', 'dark', atau 'system'), untuk halaman pengaturan. */
export function useModeChoice(): ModeChoice {
  return useSyncExternalStore(subscribeMode, modeChoice, () => 'system');
}
