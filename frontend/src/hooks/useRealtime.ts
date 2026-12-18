import { useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';

interface Sub {
  table: 'agent_runs' | 'agent_steps' | 'pending_actions';
  /** Filter Realtime, mis. "run_id=eq.<uuid>". RLS tetap membatasi ke usaha pengguna. */
  filter: string;
}

/**
 * Berlangganan perubahan tabel lewat Supabase Realtime dan memanggil `onChange`
 * (di-debounce agar banyak perubahan beruntun cukup memicu satu kali muat ulang).
 */
export function useRealtime(
  key: string | null,
  subs: Sub[],
  onChange: () => void,
  debounceMs = 250,
) {
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  });
  const subsKey = JSON.stringify(subs);

  useEffect(() => {
    if (!key) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fire = () => {
      clearTimeout(timer);
      timer = setTimeout(() => cb.current(), debounceMs);
    };
    const channel = supabase.channel(`rt-${key}-${Math.random().toString(36).slice(2, 8)}`);
    for (const s of JSON.parse(subsKey) as Sub[]) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: s.table, filter: s.filter },
        fire,
      );
    }
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [key, subsKey, debounceMs]);
}
