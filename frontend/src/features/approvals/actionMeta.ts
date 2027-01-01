import {
  BadgePercent,
  ClipboardList,
  PackageCheck,
  Send,
  Tag,
  type IconType,
} from '../../components/icons';
import type { ActionType } from '../../lib/types';

/** Label, dampak, dan teks tombol per jenis aksi kritis (DESIGN.md §6: dampak jelas sebelum menekan). */
export const ACTION_META: Record<
  ActionType,
  { badge: string; icon: IconType; impact: string; approveLabel: string }
> = {
  approve_production_plan: {
    badge: 'Rencana produksi',
    icon: ClipboardList,
    impact:
      'Jumlah di kolom Dibuat menjadi acuan karyawan untuk hari itu, menggantikan rencana sebelumnya bila ada. Stok tidak berubah sampai jumlah jadi dicatat.',
    approveLabel: 'Setujui rencana',
  },
  send_po: {
    badge: 'Kirim PO',
    icon: Send,
    impact: 'PO akan dikirim ke supplier lewat webhook dan tidak bisa dibatalkan otomatis.',
    approveLabel: 'Setujui & kirim',
  },
  apply_promo: {
    badge: 'Terapkan promo',
    icon: BadgePercent,
    impact: 'Harga jual di kasir langsung memakai diskon ini selama periode promo.',
    approveLabel: 'Setujui & terapkan',
  },
  update_price: {
    badge: 'Ubah harga',
    icon: Tag,
    impact: 'Harga jual baru berlaku untuk semua transaksi berikutnya.',
    approveLabel: 'Setujui & ubah harga',
  },
  adjust_stock: {
    badge: 'Koreksi stok',
    icon: PackageCheck,
    impact: 'Stok tercatat diganti dengan hasil hitung fisik dan dicatat sebagai mutasi koreksi.',
    approveLabel: 'Setujui & koreksi',
  },
};
