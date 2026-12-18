import { createContext, useContext } from 'react';

export interface PendingState {
  count: number;
  /** Muat ulang jumlah (dipanggil setelah menyetujui/menolak). */
  refresh: () => void;
  /** Bertambah setiap ada perubahan pending_actions; halaman bisa memakainya untuk memuat ulang. */
  version: number;
}

export const PendingContext = createContext<PendingState>({
  count: 0,
  refresh: () => {},
  version: 0,
});

export const usePending = () => useContext(PendingContext);
