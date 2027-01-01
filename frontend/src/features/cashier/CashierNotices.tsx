import { Link } from 'react-router';
import { CheckCircle2 } from '../../components/icons';
import { Notice } from '../../components/ui/Notice';
import { formatFullDay, formatRupiah } from '../../lib/format';
import { PAYMENT_LABEL } from '../../lib/labels';
import type { PaymentMethod, ProductionToday } from '../../lib/types';

export interface SavedSale {
  total: number;
  payment: PaymentMethod;
  change: number | null;
  warning: boolean;
}

/** Hasil order terakhir dan pengingat tutup hari, dibacakan juga oleh pembaca layar. */
export function CashierNotices({
  saved,
  day,
}: {
  saved: SavedSale | null;
  day: ProductionToday | undefined;
}) {
  const stale = day?.unclosed_day && day.unclosed_day < day.date ? day.unclosed_day : null;
  return (
    <div aria-live="polite" className="empty:hidden mb-4 flex flex-col gap-3">
      {saved && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-success-600/40 bg-success-600/10 p-4">
          <CheckCircle2 size={22} className="text-success-600" aria-hidden />
          <p className="flex-1 font-semibold text-ink-900">
            Order tersimpan: {formatRupiah(saved.total)}, {PAYMENT_LABEL[saved.payment]}.
          </p>
          {saved.change !== null && (
            <p className="text-xl font-bold tabular-nums text-ink-900">
              Kembalian {formatRupiah(saved.change)}
            </p>
          )}
          {saved.warning && (
            <p className="w-full text-sm text-ink-700">
              Stok tercatat kurang untuk order ini. Periksa apakah jumlah jadi hari ini sudah
              dicatat di{' '}
              <Link className="font-semibold underline" to="/produksi">
                Produksi
              </Link>
              .
            </p>
          )}
        </div>
      )}
      {stale && (
        <Notice
          tone="warning"
          action={
            <Link to="/produksi" className="font-semibold text-primary-700 underline">
              Tutup hari
            </Link>
          }
        >
          {formatFullDay(stale)} belum ditutup. Tutup dulu sebelum order pertama hari ini, supaya
          sisanya tercatat.
        </Notice>
      )}
      {day?.closed_today && (
        <Notice>
          Hari ini sudah ditutup. Order baru tetap tersimpan dan mengurangi sisa untuk besok.
        </Notice>
      )}
    </div>
  );
}
