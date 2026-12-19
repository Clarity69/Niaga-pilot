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
  /** Bahan baku (mis. es batu): dibeli & dipantau stoknya, tidak dijual. */
  is_raw_material: boolean;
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

// ---------- Analitik (F5) ----------
export interface AnalyticsSummary {
  days: number;
  period_start: string;
  revenue: number;
  revenue_prev: number;
  transactions: number;
  transactions_prev: number;
  units: number;
  units_prev: number;
  avg_ticket: number;
  critical_stock: number;
  out_of_stock: number;
}

export interface TrendPoint {
  day: string;
  revenue: number;
  transactions: number;
}

export interface TopProduct {
  product_id: string;
  sku: string;
  name: string;
  category: string;
  stock: number;
  min_stock: number;
  units: number;
  revenue: number;
  units_prev: number;
}

export interface CategorySales {
  category: string;
  units: number;
  revenue: number;
}

export interface AreaSales {
  area: string;
  lat: number | null;
  lng: number | null;
  customers: number;
  active_customers: number;
  transactions: number;
  revenue: number;
}

export type StockoutStatus = 'habis' | 'kritis' | 'segera_habis' | 'aman';
export interface StockoutRow {
  product_id: string;
  sku: string;
  name: string;
  unit: string;
  stock: number;
  min_stock: number;
  avg_daily: number;
  days_left: number | null;
  last_sold_at: string | null;
  status: StockoutStatus;
}

// ---------- Klasifikasi produk (F6) ----------
export type ProductLabel = 'laris' | 'stabil' | 'lambat' | 'berisiko_habis';
export interface ProductClassification {
  product_id: string;
  label: ProductLabel;
  confidence: number;
  reason: string;
}

// ---------- Agent & persetujuan (F7–F8) ----------
export type RunStatus =
  'planning' | 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'cancelled';
export type StepType =
  'plan' | 'tool_call' | 'tool_result' | 'reasoning' | 'approval_request' | 'final';
export type ActionType = 'send_po' | 'apply_promo' | 'update_price' | 'adjust_stock';
export type ActionStatus = 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';

export interface PlanStep {
  step: number;
  goal: string;
  tool: string | null;
}

export interface AgentRunListItem {
  id: string;
  instruction: string;
  status: RunStatus;
  summary: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgentStep {
  id: string;
  idx: number;
  type: StepType;
  tool_name: string | null;
  input: Record<string, unknown> | null;
  output: Record<string, unknown> | null;
  status: string | null;
  duration_ms: number | null;
  created_at: string;
}

export interface PendingAction {
  id: string;
  run_id: string | null;
  action_type: ActionType;
  payload: Record<string, unknown>;
  reason_from_agent: string;
  status: ActionStatus;
  decision_note: string | null;
  decided_at: string | null;
  executed_at: string | null;
  result: Record<string, unknown> | null;
  created_at: string;
  instruction?: string | null;
  decided_by_name?: string | null;
}

export interface AgentRunDetail extends AgentRunListItem {
  plan: PlanStep[] | null;
  steps: AgentStep[];
  pending_actions: PendingAction[];
}

export interface ReportFile {
  id: string;
  run_id: string | null;
  title: string;
  file_path: string;
  format: 'pdf' | 'csv';
  created_at: string;
  instruction: string | null;
}

export interface ActivityEntry {
  id: string;
  actor_type: 'user' | 'agent';
  actor_id: string | null;
  actor_name: string;
  actor_role: 'owner' | 'staff' | null;
  run_instruction: string | null;
  action: string;
  detail: Record<string, unknown> | null;
  created_at: string;
}
