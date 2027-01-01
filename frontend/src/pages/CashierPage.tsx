import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { ShoppingCart } from '../components/icons';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { CashierNotices, type SavedSale } from '../features/cashier/CashierNotices';
import { OrderPanel } from '../features/cashier/OrderPanel';
import { ProductPicker } from '../features/cashier/ProductPicker';
import { summarize } from '../features/cashier/summarize';
import { useCart } from '../features/cashier/useCart';
import { useApi } from '../hooks/useApi';
import { useRefresh } from '../hooks/useRefresh';
import { api, ApiError } from '../lib/api';
import { formatNumber, formatRupiah } from '../lib/format';
import type { Product, ProductionToday } from '../lib/types';

/** Kasir: sentuh produk, pilih pembayaran, simpan. Harga, stok, dan total akhir dihitung server. */
export default function CashierPage() {
  const { me } = useAuth();
  const { cart, patch, setQty, reset } = useCart(me!.user.id);
  const products = useApi<{ data: Product[] }>('/api/products?status=active&kind=menu');
  const day = useApi<{ data: ProductionToday }>('/api/production/today');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedSale | null>(null);

  const { reload: reloadProducts } = products;
  const { reload: reloadDay } = day;
  const refresh = useCallback(() => {
    reloadProducts();
    reloadDay();
  }, [reloadProducts, reloadDay]);
  useRefresh(refresh);
  const close = useCallback(() => setOpen(false), []);

  // Produk buatan sendiri lebih dulu (arem-arem, lalu kue), baru minuman dan lainnya
  const list = useMemo(
    () =>
      [...(products.data?.data ?? [])].sort(
        (a, b) =>
          Number(b.is_produced) - Number(a.is_produced) ||
          a.category.localeCompare(b.category) ||
          a.name.localeCompare(b.name),
      ),
    [products.data],
  );
  const byId = useMemo(() => new Map(list.map((p) => [p.id, p])), [list]);
  const reserved = useMemo(
    () => new Map((day.data?.data.products ?? []).map((p) => [p.id, p.reserved])),
    [day.data],
  );
  const lines = cart.lines.flatMap((l) => {
    const p = byId.get(l.product_id);
    return p ? [{ ...l, product: p }] : [];
  });
  const { total, pieces, cash } = summarize(cart, lines);
  const inCart = new Map(cart.lines.map((l) => [l.product_id, l.qty]));
  const locked = cart.uncertain || saving;

  const add = (id: string) => {
    setSaved(null);
    setError(null);
    setQty(id, (n) => n + 1);
  };

  async function save() {
    if (!cart.payment) return;
    setSaving(true);
    setError(null);
    try {
      const { data } = await api<{ data: { total: number; stock_warning: boolean } }>(
        '/api/sales',
        {
          method: 'POST',
          body: JSON.stringify({
            channel: cart.channel,
            payment_method: cart.payment,
            cash_received: cart.payment === 'cash' ? cash : null,
            customer_name: cart.customer.trim() || null,
            expected_total: total,
            client_request_id: cart.id,
            items: lines.map((l) => ({ product_id: l.product_id, qty: l.qty })),
          }),
        },
      );
      setSaved({
        total: Number(data.total),
        payment: cart.payment,
        change: cart.payment === 'cash' && cash !== null ? cash - Number(data.total) : null,
        warning: data.stock_warning,
      });
      reset();
      setOpen(false);
      refresh();
      // Kembalian tampil di atas halaman; kasir yang sudah menggulir ke bawah tetap harus melihatnya
      window.scrollTo({ top: 0 });
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      // Tidak ada jawaban atau server bermasalah: order bisa saja sudah tersimpan.
      const uncertain = status === 0 || status >= 500;
      patch({ uncertain });
      setError(
        uncertain
          ? 'Jawaban server tidak diterima, jadi order ini mungkin sudah tersimpan. Tekan "Simpan lagi": order yang sama tidak akan tercatat dua kali.'
          : (e as Error).message,
      );
      if (!uncertain) refresh(); // mis. harga berubah: tampilkan harga terbaru
    } finally {
      setSaving(false);
    }
  }

  const panel = (
    <OrderPanel
      cart={cart}
      lines={lines}
      gone={products.data ? cart.lines.length - lines.length : 0}
      saving={saving}
      error={error}
      patch={patch}
      setQty={setQty}
      onReset={() => {
        reset();
        setError(null);
      }}
      onSave={() => void save()}
    />
  );

  return (
    <div className="pb-20 lg:pb-0">
      <PageHeader
        title="Kasir"
        description="Sentuh produk, pilih pembayaran, lalu simpan."
        actions={
          <Link
            to="/pesanan?baru=1"
            className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-ink-900 hover:border-ink-500"
          >
            Snack Box / pesanan
          </Link>
        }
      />
      <CashierNotices saved={saved} day={day.data?.data} />

      {products.error && <ErrorBanner message={products.error} onRetry={products.reload} />}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <ProductPicker
          products={products.data ? list : null}
          failed={!!products.error}
          reserved={reserved}
          inCart={inCart}
          locked={locked}
          onAdd={add}
        />

        <aside
          aria-label="Order"
          className="sticky top-6 hidden max-h-[calc(100vh-3rem)] overflow-y-auto rounded-2xl border border-border bg-surface p-5 lg:block"
        >
          <h2 className="mb-2 text-lg font-semibold text-ink-900">Order</h2>
          {panel}
        </aside>
      </div>

      {/* Ponsel: ringkasan order menempel di atas bilah menu */}
      {cart.lines.length > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed inset-x-4 bottom-[4.5rem] z-20 flex min-h-14 items-center gap-3 rounded-2xl bg-primary-600 px-4 text-on-primary shadow-lg lg:hidden"
        >
          <ShoppingCart size={20} aria-hidden />
          <span className="text-sm">{formatNumber(pieces)} barang</span>
          <span className="flex-1 text-right text-lg font-bold tabular-nums">
            {formatRupiah(total)}
          </span>
          <span className="font-semibold">Bayar</span>
        </button>
      )}
      <div className="lg:hidden">
        <Modal open={open && cart.lines.length > 0} onClose={close} title="Order">
          {panel}
        </Modal>
      </div>
    </div>
  );
}
