import {
  Bot,
  FileText,
  Hand,
  History,
  LayoutDashboard,
  Package,
  ShoppingCart,
  Truck,
  Users,
  type IconType,
} from '../icons';
import type { ReactNode } from 'react';
import { Term } from '../ui/Term';

export interface NavItem {
  to: string;
  label: ReactNode;
  /** Label teks polos untuk aria-label & judul tab browser */
  plain: string;
  icon: IconType;
  /** Tampil di bottom bar mobile (4 menu utama, DESIGN.md §3) */
  mobile?: boolean;
  /** Menampilkan badge jumlah approval pending */
  showPendingBadge?: boolean;
  /** Judul kelompok sidebar, dipasang pada item pertama tiap kelompok. */
  group?: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    label: <Term>Dashboard</Term>,
    plain: 'Dashboard',
    icon: LayoutDashboard,
    mobile: true,
    group: 'Harian',
  },
  { to: '/agent', label: <Term>Agent</Term>, plain: 'Agent', icon: Bot, mobile: true },
  {
    to: '/persetujuan',
    label: 'Persetujuan',
    plain: 'Persetujuan',
    icon: Hand,
    mobile: true,
    showPendingBadge: true,
  },
  { to: '/penjualan', label: 'Penjualan', plain: 'Penjualan', icon: ShoppingCart, mobile: true },
  {
    to: '/produk',
    label: 'Produk & Stok',
    plain: 'Produk & Stok',
    icon: Package,
    group: 'Data usaha',
  },
  { to: '/pelanggan', label: 'Pelanggan', plain: 'Pelanggan', icon: Users },
  {
    to: '/supplier',
    label: (
      <>
        <Term>Supplier</Term> & PO
      </>
    ),
    plain: 'Supplier & PO',
    icon: Truck,
  },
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
