// Tipe data dari backend (disalin manual — frontend & backend sengaja tidak berbagi kode).
export type Channel = 'offline' | 'whatsapp' | 'online';
export type MovementType = 'in' | 'out' | 'adjust';
export type PoStatus = 'draft' | 'pending_approval' | 'sent' | 'rejected' | 'received';

export interface SupplierRef {
  id: string;
  name: string;
  is_local: boolean;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  min_stock: number;
  unit: string;
  is_active: boolean;
  supplier_id: string | null;
  supplier: SupplierRef | null;
}

export interface StockMovement {
  id: string;
  type: MovementType;
  qty: number;
  note: string | null;
  created_at: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  area: string | null;
  lat: number | null;
  lng: number | null;
}

export interface SaleListItem {
  id: string;
  channel: Channel;
  total: number;
  created_at: string;
  item_count: number;
  customer: { id: string; name: string; area: string | null } | null;
}

export interface SaleDetail extends Omit<SaleListItem, 'item_count' | 'customer'> {
  customer: { id: string; name: string; phone: string | null; area: string | null } | null;
  sale_items: {
    id: string;
    qty: number;
    price: number;
    product: { id: string; sku: string; name: string; unit: string };
  }[];
}

export interface Supplier {
  id: string;
  name: string;
  contact: string | null;
  email: string | null;
  webhook_url: string | null;
  is_local: boolean;
  product_count: number;
}

export interface PurchaseOrder {
  id: string;
  status: PoStatus;
  total: number;
  note: string | null;
  sent_at: string | null;
  created_at: string;
  created_by_agent_run: string | null;
  item_count: number;
  supplier: SupplierRef | null;
}

export interface Paged<T> {
  data: T[];
  total: number;
  page: number;
  page_size: number;
}
