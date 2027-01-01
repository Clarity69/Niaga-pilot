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
