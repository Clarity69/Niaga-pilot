-- =====================================================================
-- NiagaPilot — skema inti (AGENT.md §4)
-- Semua tabel bisnis punya business_id agar RLS sederhana & seragam.
-- Penambahan dari skema minimum (dicatat di AGENT.md):
--   * business_id pada stock_movements, sale_items, po_items, agent_steps
--   * products.supplier_id (supplier utama) untuk tool get_suppliers
--   * created_at/updated_at pada tabel yang relevan
-- =====================================================================

-- ---------- Enum ----------
create type public.user_role      as enum ('owner', 'staff');
create type public.movement_type  as enum ('in', 'out', 'adjust');
create type public.sale_channel   as enum ('offline', 'whatsapp', 'online');
create type public.po_status      as enum ('draft', 'pending_approval', 'sent', 'rejected', 'received');
create type public.promo_status   as enum ('draft', 'pending_approval', 'active', 'rejected', 'ended');
create type public.run_status     as enum ('planning', 'running', 'awaiting_approval', 'completed', 'failed', 'cancelled');
create type public.step_type      as enum ('plan', 'tool_call', 'tool_result', 'reasoning', 'approval_request', 'final');
create type public.action_type    as enum ('send_po', 'apply_promo', 'update_price', 'adjust_stock');
create type public.action_status  as enum ('pending', 'approved', 'rejected', 'executed', 'failed');
create type public.actor_type     as enum ('user', 'agent');

-- ---------- Bisnis & pengguna ----------
create table public.businesses (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  city        text not null,
  owner_id    uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

-- Satu baris per user Supabase Auth. Role menentukan hak approve (hanya owner).
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  business_id  uuid references public.businesses (id) on delete set null,
  full_name    text not null,
  role         public.user_role not null default 'staff',
  created_at   timestamptz not null default now()
);

-- ---------- Master data ----------
create table public.suppliers (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  name         text not null,
  contact      text,
  email        text,
  webhook_url  text,                       -- null → pakai SUPPLIER_WEBHOOK_DEFAULT
  is_local     boolean not null default false,
  created_at   timestamptz not null default now()
);

create table public.products (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  supplier_id  uuid references public.suppliers (id) on delete set null,
  sku          text not null,
  name         text not null,
  category     text not null,
  price        numeric(12, 2) not null check (price >= 0),
  cost         numeric(12, 2) not null check (cost >= 0),
  stock        integer not null default 0 check (stock >= 0),
  min_stock    integer not null default 0 check (min_stock >= 0),
  unit         text not null default 'pcs',
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, sku)
);

create table public.customers (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  name         text not null,
  phone        text,
  area         text,
  lat          double precision,
  lng          double precision,
  created_at   timestamptz not null default now()
);

create table public.stock_movements (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  product_id   uuid not null references public.products (id) on delete cascade,
  type         public.movement_type not null,
  qty          integer not null,            -- in/out selalu positif; adjust boleh negatif
  note         text,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);

-- ---------- Penjualan ----------
create table public.sales (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  customer_id  uuid references public.customers (id) on delete set null,
  channel      public.sale_channel not null default 'offline',
  total        numeric(14, 2) not null check (total >= 0),
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);

create table public.sale_items (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  sale_id      uuid not null references public.sales (id) on delete cascade,
  product_id   uuid not null references public.products (id),
  qty          integer not null check (qty > 0),
  price        numeric(12, 2) not null check (price >= 0)   -- harga satuan saat transaksi
);

-- ---------- Pembelian & promo ----------
create table public.purchase_orders (
  id                     uuid primary key default gen_random_uuid(),
  business_id            uuid not null references public.businesses (id) on delete cascade,
  supplier_id            uuid not null references public.suppliers (id),
  status                 public.po_status not null default 'draft',
  total                  numeric(14, 2) not null default 0,
  note                   text,
  created_by_agent_run   uuid,              -- FK ditambahkan setelah agent_runs dibuat
  sent_at                timestamptz,
  created_at             timestamptz not null default now()
);

create table public.po_items (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  po_id        uuid not null references public.purchase_orders (id) on delete cascade,
  product_id   uuid not null references public.products (id),
  qty          integer not null check (qty > 0),
  unit_cost    numeric(12, 2) not null check (unit_cost >= 0)
);

create table public.promotions (
  id                     uuid primary key default gen_random_uuid(),
  business_id            uuid not null references public.businesses (id) on delete cascade,
  product_id             uuid not null references public.products (id) on delete cascade,
  discount_pct           numeric(5, 2) not null check (discount_pct > 0 and discount_pct <= 90),
  start_at               timestamptz not null,
  end_at                 timestamptz not null,
  status                 public.promo_status not null default 'draft',
  created_by_agent_run   uuid,
  created_at             timestamptz not null default now(),
  check (end_at > start_at)
);

-- ---------- Agent ----------
create table public.agent_runs (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  user_id      uuid references auth.users (id) on delete set null,
  instruction  text not null,
  status       public.run_status not null default 'planning',
  plan         jsonb,
  summary      text,
  error        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.purchase_orders
  add constraint purchase_orders_agent_run_fk
  foreign key (created_by_agent_run) references public.agent_runs (id) on delete set null;
alter table public.promotions
  add constraint promotions_agent_run_fk
  foreign key (created_by_agent_run) references public.agent_runs (id) on delete set null;

create table public.agent_steps (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  run_id       uuid not null references public.agent_runs (id) on delete cascade,
  idx          integer not null,
  type         public.step_type not null,
  tool_name    text,
  input        jsonb,
  output       jsonb,
  status       text,
  duration_ms  integer,
  created_at   timestamptz not null default now(),
  unique (run_id, idx)
);

create table public.pending_actions (
  id                 uuid primary key default gen_random_uuid(),
  run_id             uuid references public.agent_runs (id) on delete cascade,
  business_id        uuid not null references public.businesses (id) on delete cascade,
  action_type        public.action_type not null,
  payload            jsonb not null,
  reason_from_agent  text not null check (length(reason_from_agent) > 0),
  status             public.action_status not null default 'pending',
  decided_by         uuid references auth.users (id) on delete set null,
  decision_note      text,
  decided_at         timestamptz,
  created_at         timestamptz not null default now()
);

create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  run_id       uuid references public.agent_runs (id) on delete set null,
  title        text not null,
  file_path    text not null,               -- path di bucket Storage 'reports'
  format       text not null default 'pdf' check (format in ('pdf', 'csv')),
  created_at   timestamptz not null default now()
);

create table public.audit_logs (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  actor_type   public.actor_type not null,
  actor_id     uuid,                        -- user id atau agent run id
  action       text not null,
  detail       jsonb,
  created_at   timestamptz not null default now()
);

-- ---------- Index (query dashboard & agent) ----------
create index on public.profiles (business_id);
create index on public.products (business_id);
create index on public.products (supplier_id);
create index on public.suppliers (business_id);
create index on public.customers (business_id);
create index on public.stock_movements (business_id, created_at desc);
create index on public.stock_movements (product_id, created_at desc);
create index on public.sales (business_id, created_at desc);
create index on public.sales (customer_id);
create index on public.sale_items (sale_id);
create index on public.sale_items (product_id);
create index on public.sale_items (business_id);
create index on public.purchase_orders (business_id, created_at desc);
create index on public.purchase_orders (supplier_id);
create index on public.purchase_orders (created_by_agent_run);
create index on public.po_items (po_id);
create index on public.po_items (product_id);
create index on public.po_items (business_id);
create index on public.promotions (business_id);
create index on public.promotions (product_id);
create index on public.promotions (created_by_agent_run);
create index on public.agent_runs (business_id, created_at desc);
create index on public.agent_runs (user_id);
create index on public.agent_steps (business_id);
create index on public.pending_actions (business_id, status);
create index on public.pending_actions (run_id);
create index on public.pending_actions (decided_by);
create index on public.reports (business_id, created_at desc);
create index on public.reports (run_id);
create index on public.audit_logs (business_id, created_at desc);
create index on public.businesses (owner_id);
create index on public.stock_movements (created_by);
create index on public.sales (created_by);

-- ---------- updated_at otomatis ----------
create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger agent_runs_updated_at before update on public.agent_runs
  for each row execute function public.set_updated_at();
