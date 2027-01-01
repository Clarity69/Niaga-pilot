import { useEffect } from 'react';

/** Muat ulang saat layar dibuka lagi dan setiap `seconds`, karena dua perangkat memakai data yang sama. */
export function useRefresh(reload: () => void, seconds = 60) {
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') reload();
    };
    window.addEventListener('focus', tick);
    const t = setInterval(tick, seconds * 1000);
    return () => {
      window.removeEventListener('focus', tick);
      clearInterval(t);
    };
  }, [reload, seconds]);
}
