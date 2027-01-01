import { useEffect, useState } from 'react';
import { newId } from '../../lib/id';
import type { Channel, PaymentMethod } from '../../lib/types';

export interface Cart {
  /** Kunci order: sama untuk setiap percobaan ulang, jadi server tidak menyimpannya dua kali. */
  id: string;
  lines: { product_id: string; qty: number }[];
  payment: PaymentMethod | null;
  cash: string;
  channel: Channel;
  customer: string;
  /** Sudah dikirim tetapi jawaban server tidak diterima: isi dikunci sampai ada kepastian. */
  uncertain: boolean;
}

const empty = (): Cart => ({
  id: newId(),
  lines: [],
  payment: null,
  cash: '',
  channel: 'offline',
  customer: '',
  uncertain: false,
});

function load(key: string): Cart {
  try {
    const c = JSON.parse(localStorage.getItem(key) ?? '') as Cart;
    if (typeof c.id === 'string' && Array.isArray(c.lines)) return { ...empty(), ...c };
  } catch {
    // belum ada order tersimpan, atau isinya rusak
  }
  return empty();
}

/** Order yang sedang disusun, tersimpan di perangkat ini supaya tidak hilang saat halaman dimuat ulang. */
export function useCart(userId: string) {
  const key = `niagapilot-order-${userId}`;
  const [cart, setCart] = useState(() => load(key));
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(cart));
    } catch {
      // penyimpanan penuh atau diblokir: kasir tetap bisa dipakai
    }
  }, [key, cart]);

  const patch = (p: Partial<Cart>) => setCart((c) => ({ ...c, ...p }));
  const setQty = (product_id: string, change: (qty: number) => number) =>
    setCart((c) => {
      if (c.uncertain) return c;
      const old = c.lines.find((l) => l.product_id === product_id)?.qty ?? 0;
      const qty = Math.min(1000, Math.max(0, change(old)));
      if (!old) return qty ? { ...c, lines: [...c.lines, { product_id, qty }] } : c;
      return {
        ...c,
        lines: qty
          ? c.lines.map((l) => (l.product_id === product_id ? { ...l, qty } : l))
          : c.lines.filter((l) => l.product_id !== product_id),
      };
    });
  return { cart, patch, setQty, reset: () => setCart(empty()) };
}
