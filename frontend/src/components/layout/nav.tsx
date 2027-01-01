import {
  Bot,
  CalendarRange,
  ClipboardList,
  FileText,
  Hand,
  History,
  LayoutDashboard,
  Package,
  Receipt,
  ShoppingCart,
  Truck,
  Users,
  type IconType,
} from '../icons';
import type { ReactNode } from 'react';
import type { Role } from '../../auth/context';
import { env } from '../../lib/env';
import { Term } from '../ui/Term';

export interface NavItem {
  to: string;
  label: ReactNode;
  /** Label teks polos untuk aria-label & judul tab browser */
  plain: string;
  icon: IconType;
  /** Tampil di bilah bawah ponsel untuk peran ini (masing-masing 4 menu) */
  mobile?: Role[];
  /** Menampilkan badge jumlah approval pending */
  showPendingBadge?: boolean;
  /** Hanya tampil untuk pemilik. Hak akses tetap ditegakkan di server. */
  ownerOnly?: boolean;
  /** Judul kelompok sidebar, dipasang pada item pertama tiap kelompok. */
  group?: string;
}

const ALL: Role[] = ['owner', 'staff'];

export const NAV_ITEMS: NavItem[] = [
  {
    to: '/kasir',
    label: 'Kasir',
    plain: 'Kasir',
    icon: ShoppingCart,
    mobile: ALL,
    group: 'Harian',
  },
  { to: '/pesanan', label: 'Pesanan', plain: 'Pesanan', icon: CalendarRange, mobile: ['staff'] },
  {
    to: '/produksi',
    label: 'Produksi',
    plain: 'Produksi & Sisa',
    icon: ClipboardList,
    mobile: ALL,
  },
  { to: '/penjualan', label: 'Penjualan', plain: 'Penjualan', icon: Receipt, mobile: ['staff'] },
  {
    to: '/dashboard',
    label: 'Ringkasan',
    plain: 'Ringkasan',
    icon: LayoutDashboard,
    group: 'Keputusan pemilik',
    ownerOnly: true,
  },
  {
    to: '/agent',
    label: <Term>Agent</Term>,
    plain: 'Agent',
    icon: Bot,
    mobile: ['owner'],
    ownerOnly: true,
  },
  {
    to: '/persetujuan',
    label: 'Persetujuan',
    plain: 'Persetujuan',
    icon: Hand,
    mobile: ['owner'],
    showPendingBadge: true,
    ownerOnly: true,
  },
  {
    to: '/produk',
    label: 'Produk & Stok',
    plain: 'Produk & Stok',
    icon: Package,
    group: 'Data usaha',
  },
  ...(env.legacy
    ? [
        { to: '/pelanggan', label: 'Pelanggan', plain: 'Pelanggan', icon: Users },
        { to: '/supplier', label: 'Supplier & PO', plain: 'Supplier & PO', icon: Truck },
      ]
    : []),
  { to: '/laporan', label: 'Laporan', plain: 'Laporan', icon: FileText },
  {
    to: '/log',
    label: (
      <>
        <Term>Log</Term> Aktivitas
      </>
    ),
    plain: 'Log Aktivitas',
    icon: History,
  },
];

export const navFor = (role: Role | undefined) =>
  NAV_ITEMS.filter((i) => !i.ownerOnly || role === 'owner');
/** Halaman pertama setelah masuk. */
export const homeFor = (role: Role | undefined) => (role === 'owner' ? '/dashboard' : '/kasir');
