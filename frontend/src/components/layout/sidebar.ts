import { useSyncExternalStore } from 'react';

// Sidebar desktop bisa diciutkan menjadi rel ikon. Pilihan disimpan di perangkat ini.
const KEY = 'niagapilot-sidebar';
const EVENT = 'niagapilot-sidebar';
let memory = false; // cadangan bila localStorage diblokir

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === 'collapsed';
  } catch {
    return memory;
  }
}

export function setSidebarCollapsed(collapsed: boolean) {
  memory = collapsed;
  try {
    if (collapsed) localStorage.setItem(KEY, 'collapsed');
    else localStorage.removeItem(KEY);
  } catch {
    // Penyimpanan diblokir: tetap berlaku untuk sesi ini lewat event di bawah
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}

/** true bila sidebar desktop sedang diciutkan. */
export function useSidebarCollapsed(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
