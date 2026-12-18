import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../../auth/useAuth';
import { useRealtime } from '../../hooks/useRealtime';
import { api } from '../../lib/api';
import { PendingContext } from './pending-context';

/** Jumlah aksi yang menunggu persetujuan, diperbarui real-time (badge menu "Persetujuan"). */
export function PendingProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const [count, setCount] = useState(0);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => {
    api<{ pending: number }>('/api/approvals/count')
      .then((d) => setCount(d.pending))
      .catch(() => {}); // badge bukan informasi kritis; halaman Persetujuan menampilkan error-nya sendiri
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);

  const businessId = me?.business.id ?? null;
  useRealtime(
    businessId && `pending-${businessId}`,
    [{ table: 'pending_actions', filter: `business_id=eq.${businessId}` }],
    () => {
      refresh();
      setVersion((v) => v + 1);
    },
  );

  return (
    <PendingContext.Provider value={{ count, refresh, version }}>
      {children}
    </PendingContext.Provider>
  );
}
