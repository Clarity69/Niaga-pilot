// Mode tampilan: 'light' | 'dark' dipilih pengguna, atau mengikuti sistem bila belum memilih.
// Atribut data-mode di <html> dipasang sebelum render pertama oleh skrip di index.html.
export type Mode = 'light' | 'dark';

const KEY = 'niagapilot-mode';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export function storedMode(): Mode | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

export function resolvedMode(): Mode {
  return storedMode() ?? (media().matches ? 'dark' : 'light');
}

export function setMode(mode: Mode) {
  document.documentElement.dataset.mode = mode;
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // Penyimpanan diblokir: mode tetap berlaku untuk sesi ini
  }
  window.dispatchEvent(new Event('niagapilot-mode'));
}

/** Berlangganan perubahan mode (tombol atau preferensi sistem). */
export function subscribeMode(cb: () => void) {
  const m = media();
  window.addEventListener('niagapilot-mode', cb);
  m.addEventListener('change', cb);
  return () => {
    window.removeEventListener('niagapilot-mode', cb);
    m.removeEventListener('change', cb);
  };
}

/** Pilihan yang tersimpan: mode tetap, atau 'system' bila mengikuti perangkat. */
export type ModeChoice = Mode | 'system';

export function modeChoice(): ModeChoice {
  return storedMode() ?? 'system';
}

/** Hapus pilihan pengguna sehingga tampilan kembali mengikuti preferensi sistem. */
export function followSystemMode() {
  delete document.documentElement.dataset.mode;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Penyimpanan diblokir: abaikan
  }
  window.dispatchEvent(new Event('niagapilot-mode'));
}
