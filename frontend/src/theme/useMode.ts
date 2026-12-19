import { useSyncExternalStore } from 'react';
import { resolvedMode, subscribeMode, type Mode } from './mode';

/** Mode yang sedang berlaku (pilihan pengguna atau sistem). */
export function useMode(): Mode {
  return useSyncExternalStore(subscribeMode, resolvedMode, () => 'light');
}
