import type { OrderLine } from './OrderPanel';
import type { Cart } from './useCart';

/** Angka order yang ditampilkan ke kasir. Total resmi tetap dihitung server saat disimpan. */
export function summarize(cart: Cart, lines: OrderLine[]) {
  const total = lines.reduce((s, l) => s + l.product.sale_price * l.qty, 0);
  const cash = cart.cash === '' ? null : Number(cart.cash);
  return {
    total,
    pieces: lines.reduce((s, l) => s + l.qty, 0),
    cash,
    /** Uang tunai yang diterima kurang dari total. */
    short: cart.payment === 'cash' && cash !== null && cash < total,
  };
}

/** Uang yang wajar disodorkan untuk total ini: dibulatkan ke pecahan di atasnya. 27.500 → 30.000, 40.000, 50.000. */
export function cashOptions(total: number): number[] {
  if (total <= 0) return [];
  const up = [5_000, 10_000, 20_000, 50_000, 100_000].map((n) => Math.ceil(total / n) * n);
  return [...new Set(up)]
    .filter((n) => n > total)
    .sort((a, b) => a - b)
    .slice(0, 4);
}
