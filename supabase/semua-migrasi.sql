-- NiagaPilot: seluruh skema database dalam satu berkas, untuk proyek Supabase BARU (kosong).
-- Salin semua isinya ke SQL Editor Supabase, lalu tekan Run satu kali.
-- Berjalan dalam satu transaksi: bila ada yang gagal, tidak ada yang berubah.
-- Dibuat oleh scripts/gabung-migrasi.mjs. Jangan diubah langsung.

begin;

-- ===== 20261218000001_schema.sql =====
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

-- ===== 20261218000002_rls_realtime_storage.sql =====
-- =====================================================================
-- NiagaPilot — Row Level Security, Realtime, dan Storage
--
-- Model akses:
--   * Frontend (role `authenticated`) HANYA boleh SELECT data bisnisnya sendiri.
--     Tidak ada policy INSERT/UPDATE/DELETE → frontend tidak bisa menulis langsung.
--   * Semua penulisan data bisnis lewat Express memakai service role (bypass RLS),
--     sehingga approval gate & cek role ditegakkan di satu tempat (AGENT.md §3).
--   * `anon` tidak punya akses ke tabel apa pun.
-- =====================================================================

-- ---------- Helper: bisnis & role user yang sedang login ----------
-- SECURITY DEFINER agar bisa membaca profiles tanpa memicu RLS rekursif.
create function public.current_business_id() returns uuid
language sql stable security definer
set search_path = ''
as $$
  select business_id from public.profiles where id = (select auth.uid());
$$;

create function public.current_user_role() returns public.user_role
language sql stable security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid());
$$;

revoke all on function public.current_business_id() from public, anon;
revoke all on function public.current_user_role() from public, anon;
grant execute on function public.current_business_id() to authenticated, service_role;
grant execute on function public.current_user_role() to authenticated, service_role;

-- ---------- Hak dasar tabel ----------
do $$
declare
  t text;
  tables text[] := array[
    'businesses', 'profiles', 'suppliers', 'products', 'customers', 'stock_movements',
    'sales', 'sale_items', 'purchase_orders', 'po_items', 'promotions',
    'agent_runs', 'agent_steps', 'pending_actions', 'reports', 'audit_logs'
  ];
begin
  foreach t in array tables loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end;
$$;

-- ---------- Policy SELECT per business_id ----------
create policy "baca bisnis sendiri" on public.businesses
  for select to authenticated
  using (id = (select public.current_business_id()));

create policy "baca profil satu bisnis" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or business_id = (select public.current_business_id()));

do $$
declare
  t text;
  tables text[] := array[
    'suppliers', 'products', 'customers', 'stock_movements', 'sales', 'sale_items',
    'purchase_orders', 'po_items', 'promotions', 'agent_runs', 'agent_steps',
    'pending_actions', 'reports', 'audit_logs'
  ];
begin
  foreach t in array tables loop
    execute format(
      'create policy "baca data bisnis sendiri" on public.%I for select to authenticated '
      'using (business_id = (select public.current_business_id()))', t);
  end loop;
end;
$$;

-- ---------- Realtime (timeline agent & antrean approval) ----------
alter publication supabase_realtime add table public.agent_runs, public.agent_steps, public.pending_actions;

-- ---------- Storage: bucket privat untuk laporan ----------
-- Unduhan memakai signed URL yang dibuat Express (service role), jadi tanpa policy publik.
insert into storage.buckets (id, name, public)
values ('reports', 'reports', false)
on conflict (id) do nothing;

-- ===== 20261218000003_private_helpers.sql =====
-- =====================================================================
-- Pindahkan helper RLS ke schema `private` (tidak diekspos lewat REST API),
-- sesuai saran Supabase Security Advisor (lint 0029). Policy tetap sama maknanya.
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create function private.current_business_id() returns uuid
language sql stable security definer
set search_path = ''
as $$
  select business_id from public.profiles where id = (select auth.uid());
$$;

create function private.current_user_role() returns public.user_role
language sql stable security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid());
$$;

revoke all on function private.current_business_id() from public, anon;
revoke all on function private.current_user_role() from public, anon;
grant execute on function private.current_business_id() to authenticated, service_role;
grant execute on function private.current_user_role() to authenticated, service_role;

-- Ganti policy agar memakai helper di schema private
drop policy "baca bisnis sendiri" on public.businesses;
create policy "baca bisnis sendiri" on public.businesses
  for select to authenticated
  using (id = (select private.current_business_id()));

drop policy "baca profil satu bisnis" on public.profiles;
create policy "baca profil satu bisnis" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or business_id = (select private.current_business_id()));

do $$
declare
  t text;
  tables text[] := array[
    'suppliers', 'products', 'customers', 'stock_movements', 'sales', 'sale_items',
    'purchase_orders', 'po_items', 'promotions', 'agent_runs', 'agent_steps',
    'pending_actions', 'reports', 'audit_logs'
  ];
begin
  foreach t in array tables loop
    execute format('drop policy "baca data bisnis sendiri" on public.%I', t);
    execute format(
      'create policy "baca data bisnis sendiri" on public.%I for select to authenticated '
      'using (business_id = (select private.current_business_id()))', t);
  end loop;
end;
$$;

drop function public.current_business_id();
drop function public.current_user_role();

-- ===== 20261219000004_sales_stock_functions.sql =====
-- =====================================================================
-- Fungsi transaksional untuk penjualan & mutasi stok (F4).
--
-- Kenapa di database? Agar "catat penjualan + kurangi stok + catat mutasi" terjadi
-- dalam SATU transaksi dengan baris produk terkunci (FOR UPDATE): tidak ada stok minus
-- walau dua kasir mencatat bersamaan, dan harga selalu diambil dari server (bukan klien).
--
-- Hanya service_role (Express) yang boleh memanggil. Express wajib mengirim business_id
-- dan user_id hasil verifikasi token, bukan dari input klien.
-- Error bisnis memakai errcode 'P0001' dengan pesan Bahasa Indonesia yang aman ditampilkan.
-- =====================================================================

-- Harga jual setelah promo aktif (status 'active' dan sedang berlaku). Promo terbesar yang dipakai.
create function public.effective_price(p_product_id uuid) returns numeric
language sql stable
set search_path = ''
as $$
  select round(p.price * (1 - coalesce(max(pr.discount_pct), 0) / 100))
  from public.products p
  left join public.promotions pr
    on pr.product_id = p.id
   and pr.status = 'active'
   and now() between pr.start_at and pr.end_at
  where p.id = p_product_id
  group by p.price;
$$;

-- Catat penjualan. p_items: [{"product_id": "...", "qty": 2}, ...]
create function public.create_sale(
  p_business_id uuid,
  p_user_id uuid,
  p_customer_id uuid,
  p_channel public.sale_channel,
  p_items jsonb
) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_sale_id uuid;
  v_total numeric := 0;
  v_item record;
  v_product record;
  v_price numeric;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Penjualan harus berisi minimal satu produk.' using errcode = 'P0001';
  end if;

  if p_customer_id is not null and not exists (
    select 1 from public.customers where id = p_customer_id and business_id = p_business_id
  ) then
    raise exception 'Pelanggan tidak ditemukan.' using errcode = 'P0001';
  end if;

  insert into public.sales (business_id, customer_id, channel, total, created_by)
  values (p_business_id, p_customer_id, p_channel, 0, p_user_id)
  returning id into v_sale_id;

  -- Gabungkan produk yang sama, urutkan id agar urutan penguncian konsisten (hindari deadlock).
  for v_item in
    select (e->>'product_id')::uuid as product_id, sum((e->>'qty')::int) as qty
    from jsonb_array_elements(p_items) e
    group by 1
    order by 1
  loop
    if v_item.qty is null or v_item.qty <= 0 then
      raise exception 'Jumlah produk harus lebih dari 0.' using errcode = 'P0001';
    end if;

    select id, name, stock into v_product
    from public.products
    where id = v_item.product_id and business_id = p_business_id and is_active
    for update;

    if not found then
      raise exception 'Produk tidak ditemukan atau sudah nonaktif.' using errcode = 'P0001';
    end if;
    if v_product.stock < v_item.qty then
      raise exception 'Stok % tidak cukup (sisa %).', v_product.name, v_product.stock using errcode = 'P0001';
    end if;

    v_price := public.effective_price(v_item.product_id);

    insert into public.sale_items (business_id, sale_id, product_id, qty, price)
    values (p_business_id, v_sale_id, v_item.product_id, v_item.qty, v_price);

    update public.products set stock = stock - v_item.qty where id = v_item.product_id;

    insert into public.stock_movements (business_id, product_id, type, qty, note, created_by)
    values (p_business_id, v_item.product_id, 'out', v_item.qty, 'Penjualan', p_user_id);

    v_total := v_total + v_price * v_item.qty;
  end loop;

  update public.sales set total = v_total where id = v_sale_id;
  return v_sale_id;
end;
$$;

-- Catat mutasi stok manual.
--   in     : p_qty > 0, stok bertambah
--   out    : p_qty > 0, stok berkurang (tidak boleh minus)
--   adjust : p_qty = stok HASIL HITUNG FISIK (stok di-set ke nilai ini); qty mutasi = selisihnya
-- Mengembalikan stok baru.
create function public.record_stock_movement(
  p_business_id uuid,
  p_user_id uuid,
  p_product_id uuid,
  p_type public.movement_type,
  p_qty integer,
  p_note text
) returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_stock integer;
  v_new integer;
begin
  select stock into v_stock
  from public.products
  where id = p_product_id and business_id = p_business_id
  for update;

  if not found then
    raise exception 'Produk tidak ditemukan.' using errcode = 'P0001';
  end if;

  if p_type = 'adjust' then
    if p_qty < 0 then
      raise exception 'Stok hasil hitung tidak boleh negatif.' using errcode = 'P0001';
    end if;
    v_new := p_qty;
  elsif p_qty <= 0 then
    raise exception 'Jumlah harus lebih dari 0.' using errcode = 'P0001';
  elsif p_type = 'in' then
    v_new := v_stock + p_qty;
  else
    v_new := v_stock - p_qty;
    if v_new < 0 then
      raise exception 'Stok tidak cukup (sisa %).', v_stock using errcode = 'P0001';
    end if;
  end if;

  if v_new = v_stock and p_type = 'adjust' then
    raise exception 'Stok sudah sesuai, tidak ada yang perlu dikoreksi.' using errcode = 'P0001';
  end if;

  update public.products set stock = v_new where id = p_product_id;
  insert into public.stock_movements (business_id, product_id, type, qty, note, created_by)
  values (
    p_business_id, p_product_id, p_type,
    case when p_type = 'adjust' then v_new - v_stock else p_qty end,
    p_note, p_user_id
  );
  return v_new;
end;
$$;

-- Hanya backend (service_role) yang boleh memanggil.
revoke all on function public.effective_price(uuid) from public, anon, authenticated;
revoke all on function public.create_sale(uuid, uuid, uuid, public.sale_channel, jsonb) from public, anon, authenticated;
revoke all on function public.record_stock_movement(uuid, uuid, uuid, public.movement_type, integer, text) from public, anon, authenticated;
grant execute on function public.effective_price(uuid) to service_role;
grant execute on function public.create_sale(uuid, uuid, uuid, public.sale_channel, jsonb) to service_role;
grant execute on function public.record_stock_movement(uuid, uuid, uuid, public.movement_type, integer, text) to service_role;

-- ===== 20261219000005_analytics_functions.sql =====
-- =====================================================================
-- Fungsi analitik (F5). Dipakai Dashboard/Peta (lewat Express) dan nanti oleh tool agent (F7),
-- sehingga angka yang dilihat pengguna dan yang dipakai agent berasal dari sumber yang sama.
--
-- Semua periode bersifat "rolling": p_days hari terakhir (termasuk hari ini) dibanding
-- p_days hari sebelumnya. Pengelompokan per hari memakai zona waktu usaha (WITA).
-- Hanya service_role (Express) yang boleh memanggil; business_id selalu dari token terverifikasi.
-- =====================================================================

-- Zona waktu usaha. Satu tempat agar mudah diganti jika usaha di zona lain.
create function public.business_tz() returns text
language sql immutable
set search_path = ''
as $$ select 'Asia/Makassar'::text $$;

-- Awal periode: tengah malam (WITA) p_days-1 hari lalu, dikonversi ke timestamptz.
create function public.period_start(p_days integer, p_offset_days integer default 0) returns timestamptz
language sql stable
set search_path = ''
as $$
  select ((now() at time zone public.business_tz())::date - (p_days - 1) - p_offset_days)::timestamp
         at time zone public.business_tz();
$$;

-- ---------- Ringkasan KPI: periode ini vs periode sebelumnya ----------
create function public.analytics_summary(p_business_id uuid, p_days integer default 7)
returns jsonb
language sql stable
set search_path = ''
as $$
  with bounds as (
    select public.period_start(p_days) as cur_start,
           public.period_start(p_days, p_days) as prev_start
  ),
  s as (
    select
      sum(total) filter (where created_at >= b.cur_start)                               as rev_cur,
      sum(total) filter (where created_at >= b.prev_start and created_at < b.cur_start) as rev_prev,
      count(*)   filter (where created_at >= b.cur_start)                               as tx_cur,
      count(*)   filter (where created_at >= b.prev_start and created_at < b.cur_start) as tx_prev
    from public.sales, bounds b
    where business_id = p_business_id and created_at >= b.prev_start
  ),
  u as (
    select
      coalesce(sum(i.qty) filter (where s.created_at >= b.cur_start), 0)                               as units_cur,
      coalesce(sum(i.qty) filter (where s.created_at >= b.prev_start and s.created_at < b.cur_start), 0) as units_prev
    from public.sale_items i
    join public.sales s on s.id = i.sale_id, bounds b
    where s.business_id = p_business_id and s.created_at >= b.prev_start
  )
  select jsonb_build_object(
    'days', p_days,
    'period_start', (select cur_start from bounds),
    'revenue', coalesce(s.rev_cur, 0),
    'revenue_prev', coalesce(s.rev_prev, 0),
    'transactions', s.tx_cur,
    'transactions_prev', s.tx_prev,
    'units', u.units_cur,
    'units_prev', u.units_prev,
    'avg_ticket', case when s.tx_cur > 0 then round(s.rev_cur / s.tx_cur) else 0 end,
    'critical_stock', (select count(*) from public.products
                       where business_id = p_business_id and is_active and stock <= min_stock),
    'out_of_stock', (select count(*) from public.products
                     where business_id = p_business_id and is_active and stock = 0)
  )
  from s, u;
$$;

-- ---------- Tren harian (hari tanpa penjualan tetap muncul dengan 0) ----------
create function public.analytics_trend(p_business_id uuid, p_days integer default 30)
returns table (day date, revenue numeric, transactions bigint)
language sql stable
set search_path = ''
as $$
  with days as (
    select generate_series(
      (now() at time zone public.business_tz())::date - (p_days - 1),
      (now() at time zone public.business_tz())::date,
      interval '1 day'
    )::date as day
  ),
  agg as (
    select (created_at at time zone public.business_tz())::date as day,
           sum(total) as revenue, count(*) as transactions
    from public.sales
    where business_id = p_business_id and created_at >= public.period_start(p_days)
    group by 1
  )
  select d.day, coalesce(a.revenue, 0), coalesce(a.transactions, 0)
  from days d left join agg a using (day)
  order by d.day;
$$;

-- ---------- Produk terlaris / terlemah ----------
-- p_order 'desc' = terlaris; 'asc' = paling lemah (produk aktif tanpa penjualan ikut dihitung 0).
create function public.analytics_top_products(
  p_business_id uuid, p_days integer default 7, p_limit integer default 5, p_order text default 'desc'
)
returns table (product_id uuid, sku text, name text, category text, stock integer, min_stock integer,
               units bigint, revenue numeric, units_prev bigint)
language sql stable
set search_path = ''
as $$
  with sold as (
    select i.product_id,
           sum(i.qty) filter (where s.created_at >= public.period_start(p_days))           as units,
           sum(i.qty * i.price) filter (where s.created_at >= public.period_start(p_days)) as revenue,
           sum(i.qty) filter (where s.created_at < public.period_start(p_days))            as units_prev
    from public.sale_items i
    join public.sales s on s.id = i.sale_id
    where s.business_id = p_business_id and s.created_at >= public.period_start(p_days, p_days)
    group by i.product_id
  )
  select p.id, p.sku, p.name, p.category, p.stock, p.min_stock,
         coalesce(so.units, 0), coalesce(so.revenue, 0), coalesce(so.units_prev, 0)
  from public.products p
  left join sold so on so.product_id = p.id
  where p.business_id = p_business_id and p.is_active
  order by
    case when p_order = 'asc' then coalesce(so.revenue, 0) end asc,
    case when p_order <> 'asc' then coalesce(so.revenue, 0) end desc,
    p.name
  limit least(greatest(p_limit, 1), 50);
$$;

-- ---------- Penjualan per kategori ----------
create function public.analytics_by_category(p_business_id uuid, p_days integer default 30)
returns table (category text, units bigint, revenue numeric)
language sql stable
set search_path = ''
as $$
  select p.category, sum(i.qty), sum(i.qty * i.price)
  from public.sale_items i
  join public.sales s on s.id = i.sale_id
  join public.products p on p.id = i.product_id
  where s.business_id = p_business_id and s.created_at >= public.period_start(p_days)
  group by p.category
  order by 3 desc;
$$;

-- ---------- Sebaran per area (untuk peta) ----------
-- Titik peta = rata-rata koordinat pelanggan di area tersebut.
create function public.analytics_by_area(p_business_id uuid, p_days integer default 90)
returns table (area text, lat double precision, lng double precision, customers bigint,
               active_customers bigint, transactions bigint, revenue numeric)
language sql stable
set search_path = ''
as $$
  with c as (
    select coalesce(nullif(trim(area), ''), 'Tanpa area') as area, id, lat, lng
    from public.customers
    where business_id = p_business_id
  ),
  s as (
    select customer_id, count(*) as tx, sum(total) as revenue
    from public.sales
    where business_id = p_business_id and customer_id is not null
      and created_at >= public.period_start(p_days)
    group by customer_id
  )
  select c.area, avg(c.lat), avg(c.lng), count(*),
         count(s.customer_id), coalesce(sum(s.tx), 0), coalesce(sum(s.revenue), 0)
  from c left join s on s.customer_id = c.id
  group by c.area
  order by 7 desc;
$$;

-- ---------- Prediksi stok habis ----------
-- Rata-rata penjualan harian p_days hari terakhir; days_left = stok / rata-rata (null jika tidak laku).
create function public.analytics_stockout(p_business_id uuid, p_days integer default 14)
returns table (product_id uuid, sku text, name text, unit text, stock integer, min_stock integer,
               avg_daily numeric, days_left numeric, last_sold_at timestamptz, status text)
language sql stable
set search_path = ''
as $$
  with sold as (
    select i.product_id, sum(i.qty) as units, max(s.created_at) as last_sold_at
    from public.sale_items i
    join public.sales s on s.id = i.sale_id
    where s.business_id = p_business_id and s.created_at >= public.period_start(p_days)
    group by i.product_id
  ),
  last_sale as (
    select i.product_id, max(s.created_at) as last_sold_at
    from public.sale_items i
    join public.sales s on s.id = i.sale_id
    where s.business_id = p_business_id
    group by i.product_id
  )
  select p.id, p.sku, p.name, p.unit, p.stock, p.min_stock,
         round(coalesce(so.units, 0)::numeric / p_days, 2) as avg_daily,
         case when coalesce(so.units, 0) = 0 then null
              else round(p.stock / (so.units::numeric / p_days), 1) end as days_left,
         ls.last_sold_at,
         case when p.stock = 0 then 'habis'
              when p.stock <= p.min_stock then 'kritis'
              when so.units > 0 and p.stock / (so.units::numeric / p_days) <= 3 then 'segera_habis'
              else 'aman' end as status
  from public.products p
  left join sold so on so.product_id = p.id
  left join last_sale ls on ls.product_id = p.id
  where p.business_id = p_business_id and p.is_active
  order by (p.stock = 0) desc,
           case when coalesce(so.units, 0) = 0 then null
                else p.stock / (so.units::numeric / p_days) end asc nulls last,
           p.name;
$$;

-- Hanya backend (service_role).
do $$
declare
  f text;
  fns text[] := array[
    'public.business_tz()',
    'public.period_start(integer, integer)',
    'public.analytics_summary(uuid, integer)',
    'public.analytics_trend(uuid, integer)',
    'public.analytics_top_products(uuid, integer, integer, text)',
    'public.analytics_by_category(uuid, integer)',
    'public.analytics_by_area(uuid, integer)',
    'public.analytics_stockout(uuid, integer)'
  ];
begin
  foreach f in array fns loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;

-- ===== 20261220000006_product_sales_series.sql =====
-- =====================================================================
-- Input model klasifikasi produk (F6).
-- Mengembalikan data mentah per produk aktif: deret unit terjual per hari (p_days hari terakhir,
-- urut lama → baru, hari tanpa penjualan = 0), stok, harga, modal, dan hari sejak penjualan terakhir.
-- Fitur model dihitung di AI service (Python) dari data ini — satu implementasi yang sama dengan
-- yang dipakai saat training, sehingga tidak ada selisih perhitungan antara training dan inferensi.
-- Hanya service_role (Express).
-- =====================================================================
create function public.product_sales_series(p_business_id uuid, p_days integer default 30)
returns table (product_id uuid, sku text, name text, category text, stock integer, min_stock integer,
               price numeric, cost numeric, daily_units integer[], days_since_last_sale integer)
language sql stable
set search_path = ''
as $$
  with days as (
    select generate_series(
      (now() at time zone public.business_tz())::date - (p_days - 1),
      (now() at time zone public.business_tz())::date,
      interval '1 day'
    )::date as day
  ),
  daily as (
    select i.product_id, (s.created_at at time zone public.business_tz())::date as day, sum(i.qty)::int as units
    from public.sale_items i
    join public.sales s on s.id = i.sale_id
    where s.business_id = p_business_id and s.created_at >= public.period_start(p_days)
    group by 1, 2
  ),
  last_sale as (
    select i.product_id, max(s.created_at) as last_at
    from public.sale_items i
    join public.sales s on s.id = i.sale_id
    where s.business_id = p_business_id
    group by i.product_id
  )
  select p.id, p.sku, p.name, p.category, p.stock, p.min_stock, p.price, p.cost,
         (select array_agg(coalesce(d.units, 0) order by ds.day)
            from days ds left join daily d on d.product_id = p.id and d.day = ds.day),
         ((now() at time zone public.business_tz())::date
            - (ls.last_at at time zone public.business_tz())::date)
  from public.products p
  left join last_sale ls on ls.product_id = p.id
  where p.business_id = p_business_id and p.is_active
  order by p.name;
$$;

revoke all on function public.product_sales_series(uuid, integer) from public, anon, authenticated;
grant execute on function public.product_sales_series(uuid, integer) to service_role;

-- ===== 20261220000007_agent_state.sql =====
-- =====================================================================
-- State agent untuk RESUME setelah approval (F7).
-- `state` menyimpan transkrip percakapan LLM (pesan, panggilan tool, hasil) dan panggilan tool
-- kritis yang sedang menunggu keputusan. Ditulis oleh AI service (service_role).
-- Isinya hanya data bisnis milik usaha itu sendiri, sehingga aman terbaca lewat RLS yang sama.
-- =====================================================================
alter table public.agent_runs add column state jsonb;

-- Cek cepat "masih ada run aktif?" sebelum memulai run baru (satu run aktif per usaha).
create index agent_runs_business_status_idx on public.agent_runs (business_id, status);

-- ===== 20261221000008_pending_action_result.sql =====
-- =====================================================================
-- Hasil eksekusi aksi kritis (F8): ringkasan hasil (mis. respons webhook, harga baru)
-- atau pesan kegagalan. Ditampilkan di riwayat Pusat Persetujuan dan diteruskan ke agent.
-- =====================================================================
alter table public.pending_actions add column result jsonb;
alter table public.pending_actions add column executed_at timestamptz;

-- ===== 20261222000009_raw_materials.sql =====
-- =====================================================================
-- Bahan baku (mis. es batu): barang yang dibeli dari supplier dan stoknya dipantau,
-- tetapi TIDAK dijual. Disimpan di tabel products agar bisa dipesan lewat PO yang sama.
--   * tidak bisa masuk penjualan (trigger pada sale_items)
--   * tidak ikut klasifikasi produk (product_sales_series)
--   * prediksi habis memakai mutasi keluar (pemakaian), bukan penjualan
-- =====================================================================

alter table public.products
  add column is_raw_material boolean not null default false;

comment on column public.products.is_raw_material is
  'true = bahan baku (dibeli & dipantau stoknya, tidak dijual).';

-- Tolak penjualan bahan baku di level database (berlaku untuk semua jalur penulisan).
create function public.reject_raw_material_sale() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_name text;
begin
  select name into v_name
  from public.products
  where id = new.product_id and is_raw_material;
  if found then
    raise exception '% adalah bahan baku dan tidak bisa dijual.', v_name using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger sale_items_reject_raw_material
  before insert on public.sale_items
  for each row execute function public.reject_raw_material_sale();

revoke all on function public.reject_raw_material_sale() from public, anon, authenticated;

-- Klasifikasi (laris/lambat/...) hanya untuk produk yang dijual.
create or replace function public.product_sales_series(p_business_id uuid, p_days integer default 30)
returns table (product_id uuid, sku text, name text, category text, stock integer, min_stock integer,
               price numeric, cost numeric, daily_units integer[], days_since_last_sale integer)
language sql stable
set search_path = ''
as $$
  with days as (
    select generate_series(
      (now() at time zone public.business_tz())::date - (p_days - 1),
      (now() at time zone public.business_tz())::date,
      interval '1 day'
    )::date as day
  ),
  daily as (
    select i.product_id, (s.created_at at time zone public.business_tz())::date as day, sum(i.qty)::int as units
    from public.sale_items i
    join public.sales s on s.id = i.sale_id
    where s.business_id = p_business_id and s.created_at >= public.period_start(p_days)
    group by 1, 2
  ),
  last_sale as (
    select i.product_id, max(s.created_at) as last_at
    from public.sale_items i
    join public.sales s on s.id = i.sale_id
    where s.business_id = p_business_id
    group by i.product_id
  )
  select p.id, p.sku, p.name, p.category, p.stock, p.min_stock, p.price, p.cost,
         (select array_agg(coalesce(d.units, 0) order by ds.day)
            from days ds left join daily d on d.product_id = p.id and d.day = ds.day),
         ((now() at time zone public.business_tz())::date
            - (ls.last_at at time zone public.business_tz())::date)
  from public.products p
  left join last_sale ls on ls.product_id = p.id
  where p.business_id = p_business_id and p.is_active and not p.is_raw_material
  order by p.name;
$$;

-- Prediksi stok habis: produk jual memakai penjualan; bahan baku memakai mutasi keluar (pemakaian).
-- Tipe hasil bertambah satu kolom (is_raw_material), jadi fungsi dibuat ulang.
drop function public.analytics_stockout(uuid, integer);

create function public.analytics_stockout(p_business_id uuid, p_days integer default 14)
returns table (product_id uuid, sku text, name text, unit text, stock integer, min_stock integer,
               avg_daily numeric, days_left numeric, last_sold_at timestamptz, status text,
               is_raw_material boolean)
language sql stable
set search_path = ''
as $$
  with sold as (
    select i.product_id, sum(i.qty) as units
    from public.sale_items i
    join public.sales s on s.id = i.sale_id
    where s.business_id = p_business_id and s.created_at >= public.period_start(p_days)
    group by i.product_id
  ),
  used as (
    select m.product_id, sum(m.qty) as units, max(m.created_at) as last_at
    from public.stock_movements m
    join public.products p on p.id = m.product_id and p.is_raw_material
    where m.business_id = p_business_id and m.type = 'out'
      and m.created_at >= public.period_start(p_days)
    group by m.product_id
  ),
  last_sale as (
    select i.product_id, max(s.created_at) as last_sold_at
    from public.sale_items i
    join public.sales s on s.id = i.sale_id
    where s.business_id = p_business_id
    group by i.product_id
  ),
  base as (
    select p.*,
           case when p.is_raw_material then coalesce(u.units, 0) else coalesce(so.units, 0) end as units,
           case when p.is_raw_material then u.last_at else ls.last_sold_at end as last_at
    from public.products p
    left join sold so on so.product_id = p.id
    left join used u on u.product_id = p.id
    left join last_sale ls on ls.product_id = p.id
    where p.business_id = p_business_id and p.is_active
  )
  select b.id, b.sku, b.name, b.unit, b.stock, b.min_stock,
         round(b.units::numeric / p_days, 2) as avg_daily,
         case when b.units = 0 then null else round(b.stock / (b.units::numeric / p_days), 1) end as days_left,
         b.last_at,
         case when b.stock = 0 then 'habis'
              when b.stock <= b.min_stock then 'kritis'
              when b.units > 0 and b.stock / (b.units::numeric / p_days) <= 3 then 'segera_habis'
              else 'aman' end as status,
         b.is_raw_material
  from base b
  order by (b.stock = 0) desc,
           case when b.units = 0 then null else b.stock / (b.units::numeric / p_days) end asc nulls last,
           b.name;
$$;

revoke all on function public.analytics_stockout(uuid, integer) from public, anon, authenticated;
grant execute on function public.analytics_stockout(uuid, integer) to service_role;

-- ===== 20261226000010_receive_po.sql =====
-- =====================================================================
-- Penerimaan PO: status 'sent' → 'received', stok bertambah, mutasi tercatat,
-- semuanya dalam SATU transaksi.
--
-- Baris PO dikunci (FOR UPDATE) sebelum statusnya diperiksa, sehingga dua panggilan
-- bersamaan tidak bisa menambah stok dua kali: panggilan kedua menunggu, lalu melihat
-- status sudah 'received' dan ditolak.
--
-- Hanya service_role (Express) yang boleh memanggil; business_id dan user_id berasal
-- dari token yang sudah diverifikasi, bukan dari input klien.
-- =====================================================================
create function public.receive_purchase_order(p_business_id uuid, p_user_id uuid, p_po_id uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_status public.po_status;
  v_item record;
  v_count integer := 0;
begin
  select status into v_status
  from public.purchase_orders
  where id = p_po_id and business_id = p_business_id
  for update;

  if not found then
    raise exception 'PO tidak ditemukan.' using errcode = 'P0001';
  end if;
  if v_status = 'received' then
    raise exception 'Barang untuk PO ini sudah diterima.' using errcode = 'P0001';
  end if;
  if v_status <> 'sent' then
    raise exception 'Hanya PO yang sudah terkirim yang bisa diterima.' using errcode = 'P0001';
  end if;

  -- Urut per produk agar urutan penguncian konsisten dengan create_sale (hindari deadlock).
  for v_item in
    select product_id, sum(qty)::integer as qty
    from public.po_items
    where po_id = p_po_id and business_id = p_business_id
    group by product_id
    order by product_id
  loop
    perform public.record_stock_movement(
      p_business_id, p_user_id, v_item.product_id, 'in'::public.movement_type, v_item.qty, 'Penerimaan PO'
    );
    v_count := v_count + 1;
  end loop;

  update public.purchase_orders set status = 'received' where id = p_po_id;
  return v_count;
end;
$$;

revoke all on function public.receive_purchase_order(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.receive_purchase_order(uuid, uuid, uuid) to service_role;

-- ===== 20270101000010_pos_produksi.sql =====
-- =====================================================================
-- POS + rencana produksi harian
--
-- Isi:
--   1. Kasir: metode pembayaran, uang diterima, nama pemesan, kunci anti-dobel, pembatalan order,
--      dan order tetap diterima saat stok tercatat kurang (stok boleh minus, ditandai untuk dicek).
--   2. Produksi harian: jumlah jadi, tutup hari (sisa layak jual / dibuang / selisih hitung).
--   3. Pesanan khusus (Snack Box dll.) dengan isi per varian, karena isinya mengikuti budget pemesan.
--   4. Rencana produksi: dibuat agent atau pemilik, berlaku hanya setelah disetujui pemilik,
--      dan punya batas waktu persetujuan.
--   5. Analitik membaca penjualan sah saja (order yang dibatalkan tidak dihitung).
--
-- Semua fungsi tulis hanya untuk service_role (Express). business_id dan user_id berasal dari token
-- yang sudah diverifikasi, bukan dari input klien. Error bisnis memakai errcode P0001.
-- File ini aman dijalankan dalam satu transaksi (mis. Supabase SQL Editor).
-- =====================================================================

-- ---------- Enum ----------
alter type public.action_type add value if not exists 'approve_production_plan';
alter type public.action_status add value if not exists 'expired';

create type public.payment_method as enum ('cash', 'qris', 'transfer');
create type public.order_status as enum ('confirmed', 'completed', 'cancelled');
create type public.plan_status as enum ('draft', 'pending_approval', 'approved', 'rejected', 'superseded', 'expired');

-- ---------- Pengaturan usaha ----------
alter table public.businesses
  add column closed_weekdays smallint[] not null default '{0}'
    check (closed_weekdays <@ array[0,1,2,3,4,5,6]::smallint[] and cardinality(closed_weekdays) < 7),
  add column plan_deadline time not null default '05:00';
comment on column public.businesses.closed_weekdays is 'Hari tutup mingguan, 0 = Minggu … 6 = Sabtu.';
comment on column public.businesses.plan_deadline is
  'Jam (WITA) pada hari produksi; rencana yang belum disetujui sampai jam ini kedaluwarsa.';

-- ---------- Produk ----------
alter table public.products add column is_produced boolean not null default false;
comment on column public.products.is_produced is
  'true = dibuat sendiri setiap hari (arem-arem, kue). Stoknya diisi lewat produksi & tutup hari.';
alter table public.products add constraint products_kind_check check (not (is_produced and is_raw_material));
-- Order tidak boleh ditolak hanya karena jumlah jadi belum sempat dicatat. Stok minus berarti
-- "terjual lebih banyak dari yang tercatat" dan pulih sendiri begitu jumlah jadi dicatat.
alter table public.products drop constraint products_stock_check;

-- ---------- Penjualan ----------
alter table public.sales
  add column payment_method public.payment_method not null default 'cash',
  add column cash_received numeric(14, 2) check (cash_received >= 0),
  add column customer_name text check (length(customer_name) <= 80),
  add column stock_warning boolean not null default false,
  add column client_request_id uuid,
  add column special_order_id uuid,
  add column voided_at timestamptz,
  add column voided_by uuid references auth.users (id) on delete set null,
  add column void_reason text;
-- Tombol ditekan dua kali atau jaringan putus lalu dicoba ulang: order yang sama tidak tersimpan dobel.
create unique index sales_client_request_idx on public.sales (business_id, client_request_id);

create view public.valid_sales with (security_invoker = true) as
  select * from public.sales where voided_at is null;
revoke all on public.valid_sales from public, anon, authenticated;
grant select on public.valid_sales to service_role;

-- ---------- Produksi & tutup hari ----------
create table public.production_entries (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  product_id       uuid not null references public.products (id) on delete cascade,
  production_date  date not null,
  qty              integer not null check (qty between 1 and 5000),
  client_request_id uuid,
  created_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  voided_at        timestamptz,
  voided_by        uuid references auth.users (id) on delete set null,
  unique (business_id, client_request_id, product_id)
);

create table public.daily_closings (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  closing_date  date not null,
  note          text,
  closed_by     uuid references auth.users (id) on delete set null,
  closed_at     timestamptz not null default now(),
  unique (business_id, closing_date)
);

create table public.daily_closing_items (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses (id) on delete cascade,
  closing_id      uuid not null references public.daily_closings (id) on delete cascade,
  product_id      uuid not null references public.products (id) on delete cascade,
  expected_qty    integer not null,                          -- stok tercatat sebelum dihitung
  kept_qty        integer not null check (kept_qty >= 0),    -- sisa yang masih layak dijual besok
  wasted_qty      integer not null check (wasted_qty >= 0),  -- dibuang / tidak layak jual
  difference_qty  integer generated always as (kept_qty + wasted_qty - expected_qty) stored,
  unique (closing_id, product_id)
);

-- ---------- Pesanan khusus ----------
create table public.special_orders (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses (id) on delete cascade,
  customer_name   text not null check (length(customer_name) between 1 and 80),
  title           text not null check (length(title) between 1 and 80),
  due_date        date not null,
  due_time        time,
  box_count       integer check (box_count between 1 and 2000),
  total_price     numeric(14, 2) not null check (total_price >= 0),
  deposit         numeric(14, 2) not null default 0 check (deposit >= 0),
  note            text check (length(note) <= 500),
  status          public.order_status not null default 'confirmed',
  sale_id         uuid references public.sales (id) on delete set null,
  cancel_reason   text,
  client_request_id uuid,
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (deposit <= total_price),
  unique (business_id, client_request_id)
);
alter table public.sales add constraint sales_special_order_fk
  foreign key (special_order_id) references public.special_orders (id) on delete set null;

create table public.special_order_items (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  order_id     uuid not null references public.special_orders (id) on delete cascade,
  product_id   uuid not null references public.products (id),
  qty          integer not null check (qty between 1 and 20000),   -- jumlah total, bukan per box
  unique (order_id, product_id)
);

-- ---------- Rencana produksi ----------
create table public.production_plans (
  id                    uuid primary key default gen_random_uuid(),
  business_id           uuid not null references public.businesses (id) on delete cascade,
  target_date           date not null,
  status                public.plan_status not null,
  note                  text,
  context               jsonb not null default '{}',   -- peringatan, pesanan, batasan saat rencana disusun
  created_by_agent_run  uuid references public.agent_runs (id) on delete set null,
  created_by            uuid references auth.users (id) on delete set null,
  approved_by           uuid references auth.users (id) on delete set null,
  approved_at           timestamptz,
  created_at            timestamptz not null default now()
);
-- Dipakai API untuk menampilkan nama penyetuju
alter table public.production_plans add constraint production_plans_approved_by_profile_fk
  foreign key (approved_by) references public.profiles (id) on delete set null;
-- Paling banyak satu rencana berlaku per tanggal.
create unique index production_plans_one_approved_idx
  on public.production_plans (business_id, target_date) where status = 'approved';

create table public.production_plan_items (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  plan_id        uuid not null references public.production_plans (id) on delete cascade,
  product_id     uuid not null references public.products (id),
  forecast_qty   integer not null check (forecast_qty >= 0),
  order_qty      integer not null check (order_qty >= 0),
  leftover_qty   integer not null check (leftover_qty >= 0),
  suggested_qty  integer not null check (suggested_qty >= 0),
  final_qty      integer check (final_qty between 0 and 5000),   -- terisi saat pemilik menyetujui
  basis          jsonb not null default '{}',
  unique (plan_id, product_id)
);

alter table public.pending_actions add column expires_at timestamptz;

-- ---------- Index ----------
create index on public.sales (special_order_id);
create index on public.sales (voided_by);
create index on public.production_entries (business_id, production_date);
create index on public.production_entries (product_id);
create index on public.daily_closing_items (product_id);
create index on public.daily_closing_items (business_id);
create index on public.special_orders (business_id, due_date, status);
create index on public.special_orders (sale_id);
create index on public.special_order_items (product_id);
create index on public.special_order_items (business_id);
create index on public.production_plans (business_id, target_date);
create index on public.production_plans (created_by_agent_run);
create index on public.production_plan_items (product_id);
create index on public.production_plan_items (business_id);

-- ---------- RLS: sama dengan tabel lain (login hanya boleh membaca data usahanya) ----------
do $$
declare t text;
begin
  foreach t in array array['production_entries', 'daily_closings', 'daily_closing_items', 'special_orders',
                           'special_order_items', 'production_plans', 'production_plan_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "baca data bisnis sendiri" on public.%I for select to authenticated '
                   'using (business_id = (select private.current_business_id()))', t);
  end loop;
end;
$$;

-- =====================================================================
-- Fungsi bantu
-- =====================================================================
create function public.business_today() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone public.business_tz())::date $$;

-- Kunci per usaha untuk operasi harian (produksi, tutup hari, pembatalan, pesanan) supaya dua perangkat
-- yang menekan tombol bersamaan diproses bergantian. Urutan kunci: usaha dulu, baru baris produk.
create function public.lock_business_day(p_business_id uuid) returns void
language sql set search_path = ''
as $$ select pg_advisory_xact_lock(hashtextextended('niagapilot:' || p_business_id::text, 0)) $$;

-- =====================================================================
-- Kasir
-- =====================================================================
drop function public.create_sale(uuid, uuid, uuid, public.sale_channel, jsonb);

-- p_items: [{"product_id": "...", "qty": 2}, ...]. Harga selalu dari server.
-- p_expected_total: total yang dilihat kasir; ditolak bila harga sudah berubah, supaya uang kembalian benar.
create function public.create_sale(
  p_business_id uuid, p_user_id uuid, p_channel public.sale_channel, p_items jsonb,
  p_payment_method public.payment_method, p_cash_received numeric default null,
  p_customer_name text default null, p_expected_total numeric default null,
  p_client_request_id uuid default null
) returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_sale_id uuid;
  v_total numeric := 0;
  v_item record;
  v_product record;
  v_price numeric;
  v_short boolean := false;
begin
  perform public.lock_business_day(p_business_id);
  if p_client_request_id is not null then
    select id into v_sale_id from public.sales
    where business_id = p_business_id and client_request_id = p_client_request_id;
    if found then return v_sale_id; end if;   -- percobaan ulang dari order yang sudah tersimpan
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order harus berisi minimal satu produk.' using errcode = 'P0001';
  end if;

  insert into public.sales (business_id, channel, total, created_by, payment_method, cash_received,
                            customer_name, client_request_id)
  values (p_business_id, p_channel, 0, p_user_id, p_payment_method,
          case when p_payment_method = 'cash' then p_cash_received end,
          nullif(trim(p_customer_name), ''), p_client_request_id)
  returning id into v_sale_id;

  for v_item in
    select (e->>'product_id')::uuid as product_id, sum((e->>'qty')::int) as qty
    from jsonb_array_elements(p_items) e group by 1 order by 1
  loop
    if v_item.qty is null or v_item.qty <= 0 then
      raise exception 'Jumlah produk harus lebih dari 0.' using errcode = 'P0001';
    end if;
    select id, name, stock into v_product from public.products
    where id = v_item.product_id and business_id = p_business_id and is_active
    for update;
    if not found then
      raise exception 'Produk tidak ditemukan atau sudah nonaktif.' using errcode = 'P0001';
    end if;
    v_short := v_short or v_product.stock < v_item.qty;
    v_price := public.effective_price(v_item.product_id);

    insert into public.sale_items (business_id, sale_id, product_id, qty, price)
    values (p_business_id, v_sale_id, v_item.product_id, v_item.qty, v_price);
    update public.products set stock = stock - v_item.qty where id = v_item.product_id;
    insert into public.stock_movements (business_id, product_id, type, qty, note, created_by)
    values (p_business_id, v_item.product_id, 'out', v_item.qty, 'Penjualan', p_user_id);
    v_total := v_total + v_price * v_item.qty;
  end loop;

  if p_expected_total is not null and p_expected_total <> v_total then
    raise exception 'Harga berubah: total sekarang Rp%. Periksa lagi order ini.',
      replace(to_char(v_total, 'FM999,999,999,990'), ',', '.') using errcode = 'P0001';
  end if;
  if p_payment_method = 'cash' and p_cash_received is not null and p_cash_received < v_total then
    raise exception 'Uang yang diterima kurang dari total.' using errcode = 'P0001';
  end if;
  update public.sales set total = v_total, stock_warning = v_short where id = v_sale_id;
  return v_sale_id;
end;
$$;

-- Batalkan order. Hanya pada hari yang sama; staf hanya order yang ia catat sendiri.
create function public.void_sale(
  p_business_id uuid, p_user_id uuid, p_is_owner boolean, p_sale_id uuid, p_reason text
) returns numeric
language plpgsql set search_path = ''
as $$
declare
  v_sale public.sales;
  v_item record;
begin
  perform public.lock_business_day(p_business_id);
  select * into v_sale from public.sales where id = p_sale_id and business_id = p_business_id for update;
  if not found then raise exception 'Order tidak ditemukan.' using errcode = 'P0001'; end if;
  if v_sale.voided_at is not null then
    raise exception 'Order ini sudah dibatalkan.' using errcode = 'P0001';
  end if;
  if (v_sale.created_at at time zone public.business_tz())::date <> public.business_today() then
    raise exception 'Order hanya bisa dibatalkan pada hari yang sama.' using errcode = 'P0001';
  end if;
  if not p_is_owner and v_sale.created_by is distinct from p_user_id then
    raise exception 'Hanya pemilik yang bisa membatalkan order yang dicatat orang lain.' using errcode = 'P0001';
  end if;
  -- Setelah tutup hari, stok sudah disamakan dengan hitungan fisik; mengembalikan stok di sini akan merusaknya.
  if exists (select 1 from public.daily_closings
             where business_id = p_business_id and closing_date = public.business_today()) then
    raise exception 'Hari ini sudah ditutup. Buka kembali tutup hari sebelum membatalkan order.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Alasan pembatalan wajib diisi.' using errcode = 'P0001';
  end if;

  for v_item in select product_id, qty from public.sale_items where sale_id = p_sale_id order by product_id loop
    update public.products set stock = stock + v_item.qty where id = v_item.product_id;
    insert into public.stock_movements (business_id, product_id, type, qty, note, created_by)
    values (p_business_id, v_item.product_id, 'in', v_item.qty, 'Order dibatalkan', p_user_id);
  end loop;
  update public.sales set voided_at = now(), voided_by = p_user_id, void_reason = trim(p_reason)
  where id = p_sale_id;
  -- Pesanan khusus yang penyerahannya dibatalkan kembali menjadi pesanan aktif.
  update public.special_orders set status = 'confirmed', sale_id = null, updated_at = now()
  where id = v_sale.special_order_id and sale_id = p_sale_id;
  return v_sale.total;
end;
$$;

-- =====================================================================
-- Produksi & tutup hari
-- =====================================================================

-- Catat jumlah jadi hari ini. p_items: [{"product_id": "...", "qty": 30}]. Boleh beberapa kali sehari.
create function public.record_production(
  p_business_id uuid, p_user_id uuid, p_items jsonb, p_client_request_id uuid default null
) returns integer
language plpgsql set search_path = ''
as $$
declare
  v_today date := public.business_today();
  v_item record;
  v_total integer := 0;
begin
  perform public.lock_business_day(p_business_id);
  if p_client_request_id is not null then
    select sum(qty) into v_total from public.production_entries
    where business_id = p_business_id and client_request_id = p_client_request_id;
    if v_total is not null then return v_total; end if;
    v_total := 0;
  end if;
  if exists (select 1 from public.daily_closings where business_id = p_business_id and closing_date = v_today) then
    raise exception 'Hari ini sudah ditutup. Buka kembali tutup hari sebelum mencatat produksi.' using errcode = 'P0001';
  end if;
  for v_item in
    select (e->>'product_id')::uuid as product_id, sum((e->>'qty')::int)::int as qty
    from jsonb_array_elements(p_items) e group by 1 order by 1
  loop
    if v_item.qty is null or v_item.qty <= 0 then
      raise exception 'Jumlah jadi harus lebih dari 0.' using errcode = 'P0001';
    end if;
    update public.products set stock = stock + v_item.qty
    where id = v_item.product_id and business_id = p_business_id and is_active and is_produced;
    if not found then
      raise exception 'Produk tidak ditemukan atau bukan produk yang dibuat sendiri.' using errcode = 'P0001';
    end if;
    insert into public.production_entries (business_id, product_id, production_date, qty, client_request_id, created_by)
    values (p_business_id, v_item.product_id, v_today, v_item.qty, p_client_request_id, p_user_id);
    insert into public.stock_movements (business_id, product_id, type, qty, note, created_by)
    values (p_business_id, v_item.product_id, 'in', v_item.qty, 'Produksi', p_user_id);
    v_total := v_total + v_item.qty;
  end loop;
  if v_total = 0 then raise exception 'Isi jumlah jadi minimal satu produk.' using errcode = 'P0001'; end if;
  return v_total;
end;
$$;

-- Salah ketik jumlah jadi: batalkan catatannya (hari ini saja), lalu catat ulang.
create function public.void_production(p_business_id uuid, p_user_id uuid, p_entry_id uuid) returns jsonb
language plpgsql set search_path = ''
as $$
declare
  v_entry record;
begin
  perform public.lock_business_day(p_business_id);
  select e.*, p.name into v_entry from public.production_entries e join public.products p on p.id = e.product_id
  where e.id = p_entry_id and e.business_id = p_business_id for update of e;
  if not found or v_entry.voided_at is not null then
    raise exception 'Catatan produksi tidak ditemukan atau sudah dibatalkan.' using errcode = 'P0001';
  end if;
  if v_entry.production_date <> public.business_today() then
    raise exception 'Catatan produksi hanya bisa dibatalkan pada hari yang sama.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.daily_closings
             where business_id = p_business_id and closing_date = v_entry.production_date) then
    raise exception 'Hari ini sudah ditutup. Buka kembali tutup hari lebih dulu.' using errcode = 'P0001';
  end if;
  update public.production_entries set voided_at = now(), voided_by = p_user_id where id = p_entry_id;
  update public.products set stock = stock - v_entry.qty where id = v_entry.product_id;
  insert into public.stock_movements (business_id, product_id, type, qty, note, created_by)
  values (p_business_id, v_entry.product_id, 'out', v_entry.qty, 'Catatan produksi dibatalkan', p_user_id);
  return jsonb_build_object('name', v_entry.name, 'qty', v_entry.qty);
end;
$$;

-- Hari terakhir yang punya kegiatan (penjualan atau produksi) tetapi belum ditutup, paling jauh 7 hari.
create function public.unclosed_day(p_business_id uuid) returns date
language sql stable set search_path = ''
as $$
  with act as (
    select (created_at at time zone public.business_tz())::date as day from public.valid_sales
    where business_id = p_business_id and created_at >= public.period_start(8)
    union
    select production_date from public.production_entries
    where business_id = p_business_id and voided_at is null and production_date >= public.business_today() - 7
  ),
  last_act as (select max(day) as day from act)
  select day from last_act
  where day is not null
    and not exists (select 1 from public.daily_closings c
                    where c.business_id = p_business_id and c.closing_date >= last_act.day);
$$;

-- Tutup hari. p_items harus memuat SEMUA produk yang dibuat sendiri dan masih aktif:
--   [{"product_id": "...", "kept": 4, "wasted": 2}]
-- Stok menjadi jumlah sisa yang masih layak jual. Selisih terhadap stok tercatat disimpan, tidak disembunyikan.
create function public.close_day(
  p_business_id uuid, p_user_id uuid, p_date date, p_items jsonb, p_note text default null
) returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_open date;
  v_id uuid;
  v_p record;
  v_kept integer;
  v_wasted integer;
  v_diff integer;
begin
  perform public.lock_business_day(p_business_id);
  if exists (select 1 from public.daily_closings where business_id = p_business_id and closing_date = p_date) then
    raise exception 'Hari ini sudah ditutup. Buka kembali dulu bila ingin mengubah.' using errcode = 'P0001';
  end if;
  v_open := public.unclosed_day(p_business_id);
  if v_open is null or p_date <> v_open then
    raise exception 'Tanggal itu tidak bisa ditutup: tidak ada kegiatan, atau sudah ada kegiatan di hari sesudahnya.'
      using errcode = 'P0001';
  end if;

  insert into public.daily_closings (business_id, closing_date, note, closed_by)
  values (p_business_id, p_date, nullif(trim(p_note), ''), p_user_id) returning id into v_id;

  for v_p in
    select p.id, p.name, p.stock, e.kept, e.wasted
    from public.products p
    left join lateral (
      select (x->>'kept')::int as kept, (x->>'wasted')::int as wasted
      from jsonb_array_elements(p_items) x where (x->>'product_id')::uuid = p.id limit 1
    ) e on true
    where p.business_id = p_business_id and p.is_produced and p.is_active
    order by p.id for update of p
  loop
    if v_p.kept is null or v_p.wasted is null or v_p.kept < 0 or v_p.wasted < 0 then
      raise exception 'Sisa % belum diisi. Isi 0 bila memang habis.', v_p.name using errcode = 'P0001';
    end if;
    v_kept := v_p.kept; v_wasted := v_p.wasted;
    v_diff := v_kept + v_wasted - v_p.stock;
    insert into public.daily_closing_items (business_id, closing_id, product_id, expected_qty, kept_qty, wasted_qty)
    values (p_business_id, v_id, v_p.id, v_p.stock, v_kept, v_wasted);
    if v_diff <> 0 then
      insert into public.stock_movements (business_id, product_id, type, qty, note, created_by)
      values (p_business_id, v_p.id, 'adjust', v_diff, 'Selisih hitung saat tutup hari', p_user_id);
    end if;
    if v_wasted > 0 then
      insert into public.stock_movements (business_id, product_id, type, qty, note, created_by)
      values (p_business_id, v_p.id, 'out', v_wasted, 'Dibuang saat tutup hari', p_user_id);
    end if;
    update public.products set stock = v_kept where id = v_p.id;
  end loop;
  return v_id;
end;
$$;

-- Buka kembali tutup hari terakhir (salah isi, atau masih ada penjualan). Stok dikembalikan seperti
-- sebelum ditutup, tanpa menghapus efek penjualan yang terjadi sesudahnya.
create function public.reopen_day(p_business_id uuid, p_user_id uuid, p_date date) returns void
language plpgsql set search_path = ''
as $$
declare
  v_id uuid;
  v_i record;
begin
  perform public.lock_business_day(p_business_id);
  select id into v_id from public.daily_closings
  where business_id = p_business_id and closing_date = p_date
    and closing_date = (select max(closing_date) from public.daily_closings where business_id = p_business_id);
  if v_id is null then
    raise exception 'Hanya tutup hari terakhir yang bisa dibuka kembali.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.valid_sales where business_id = p_business_id
               and (created_at at time zone public.business_tz())::date > p_date)
     or exists (select 1 from public.production_entries where business_id = p_business_id
               and voided_at is null and production_date > p_date) then
    raise exception 'Sudah ada penjualan atau produksi setelah hari itu, jadi tidak bisa dibuka kembali.'
      using errcode = 'P0001';
  end if;
  for v_i in select * from public.daily_closing_items where closing_id = v_id order by product_id loop
    update public.products set stock = stock + v_i.expected_qty - v_i.kept_qty where id = v_i.product_id;
    if v_i.expected_qty <> v_i.kept_qty then
      insert into public.stock_movements (business_id, product_id, type, qty, note, created_by)
      values (p_business_id, v_i.product_id, 'adjust', v_i.expected_qty - v_i.kept_qty,
              'Tutup hari dibuka kembali', p_user_id);
    end if;
  end loop;
  delete from public.daily_closings where id = v_id;
end;
$$;

-- Angka per produk per hari untuk produk yang dibuat sendiri: dasar saran produksi dan halaman riwayat.
-- big_qty = jumlah dari order yang membeli 10 buah atau lebih produk buatan sendiri sekaligus.
create function public.production_daily(p_business_id uuid, p_from date, p_to date)
returns table (day date, product_id uuid, produced integer, sold integer, sold_big integer, sold_order integer,
               kept integer, wasted integer, difference integer, closed boolean)
language sql stable set search_path = ''
as $$
  with lines as (
    select (s.created_at at time zone public.business_tz())::date as day, i.product_id, i.qty,
           s.special_order_id is not null as is_order,
           sum(i.qty) over (partition by s.id) >= 10 as is_big
    from public.valid_sales s
    join public.sale_items i on i.sale_id = s.id
    join public.products p on p.id = i.product_id and p.is_produced
    where s.business_id = p_business_id
      and s.created_at >= (p_from::timestamp at time zone public.business_tz())
      and s.created_at < ((p_to + 1)::timestamp at time zone public.business_tz())
  ),
  sold as (
    select l.day, l.product_id,
           sum(l.qty) filter (where not l.is_order) as sold,
           sum(l.qty) filter (where not l.is_order and l.is_big) as big,
           sum(l.qty) filter (where l.is_order) as ord
    from lines l group by 1, 2
  ),
  made as (
    select e.production_date as day, e.product_id, sum(e.qty) as qty from public.production_entries e
    where e.business_id = p_business_id and e.voided_at is null and e.production_date between p_from and p_to
    group by 1, 2
  ),
  -- Hari buka = ada penjualan apa pun atau ada produksi
  open_days as (
    select (created_at at time zone public.business_tz())::date as day from public.valid_sales
    where business_id = p_business_id
      and created_at >= (p_from::timestamp at time zone public.business_tz())
      and created_at < ((p_to + 1)::timestamp at time zone public.business_tz())
    union select day from made
  )
  select d.day, p.id, coalesce(m.qty, 0)::int, coalesce(s.sold, 0)::int, coalesce(s.big, 0)::int,
         coalesce(s.ord, 0)::int, ci.kept_qty, ci.wasted_qty, ci.difference_qty, c.id is not null
  from open_days d
  join public.products p on p.business_id = p_business_id and p.is_produced and p.is_active
  left join sold s on s.day = d.day and s.product_id = p.id
  left join made m on m.day = d.day and m.product_id = p.id
  left join public.daily_closings c on c.business_id = p_business_id and c.closing_date = d.day
  left join public.daily_closing_items ci on ci.closing_id = c.id and ci.product_id = p.id
  order by d.day, p.name;
$$;

-- =====================================================================
-- Pesanan khusus
-- =====================================================================

-- Tambah (p_id null) atau ubah pesanan yang masih aktif. p_order berisi kolom pesanan, p_items isi per varian.
create function public.save_special_order(
  p_business_id uuid, p_user_id uuid, p_id uuid, p_order jsonb, p_items jsonb,
  p_client_request_id uuid default null
) returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_due date := (p_order->>'due_date')::date;
  v_bad integer;
begin
  perform public.lock_business_day(p_business_id);
  if p_id is null and p_client_request_id is not null then
    select id into v_id from public.special_orders
    where business_id = p_business_id and client_request_id = p_client_request_id;
    if found then return v_id; end if;
  end if;
  if v_due < public.business_today() then
    raise exception 'Tanggal ambil sudah lewat.' using errcode = 'P0001';
  end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then
    raise exception 'Isi pesanan minimal satu produk.' using errcode = 'P0001';
  end if;
  select count(*) into v_bad from jsonb_array_elements(p_items) e
  where not exists (select 1 from public.products p where p.id = (e->>'product_id')::uuid
                    and p.business_id = p_business_id and p.is_active and not p.is_raw_material);
  if v_bad > 0 then raise exception 'Ada produk yang tidak ditemukan atau nonaktif.' using errcode = 'P0001'; end if;

  if p_id is null then
    insert into public.special_orders (business_id, customer_name, title, due_date, due_time, box_count,
                                       total_price, deposit, note, client_request_id, created_by)
    values (p_business_id, p_order->>'customer_name', p_order->>'title', v_due, (p_order->>'due_time')::time,
            (p_order->>'box_count')::int, (p_order->>'total_price')::numeric,
            coalesce((p_order->>'deposit')::numeric, 0), p_order->>'note', p_client_request_id, p_user_id)
    returning id into v_id;
  else
    update public.special_orders set
      customer_name = p_order->>'customer_name', title = p_order->>'title', due_date = v_due,
      due_time = (p_order->>'due_time')::time, box_count = (p_order->>'box_count')::int,
      total_price = (p_order->>'total_price')::numeric, deposit = coalesce((p_order->>'deposit')::numeric, 0),
      note = p_order->>'note', updated_at = now()
    where id = p_id and business_id = p_business_id and status = 'confirmed';
    if not found then
      raise exception 'Pesanan tidak ditemukan atau sudah selesai/dibatalkan.' using errcode = 'P0001';
    end if;
    delete from public.special_order_items where order_id = p_id;
  end if;
  insert into public.special_order_items (business_id, order_id, product_id, qty)
  select p_business_id, v_id, (e->>'product_id')::uuid, sum((e->>'qty')::int)
  from jsonb_array_elements(p_items) e group by (e->>'product_id')::uuid;
  return v_id;
end;
$$;

-- Serahkan pesanan: isi mengurangi stok per varian, dan nilainya masuk penjualan.
-- Harga kesepakatan dibagi ke tiap isi sebanding harga jualnya, supaya omzet per produk tetap masuk akal.
create function public.complete_special_order(
  p_business_id uuid, p_user_id uuid, p_order_id uuid, p_payment_method public.payment_method
) returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_o public.special_orders;
  v_sale uuid;
  v_i record;
  v_base numeric;
  v_units numeric;
  v_short boolean := false;
begin
  perform public.lock_business_day(p_business_id);
  select * into v_o from public.special_orders where id = p_order_id and business_id = p_business_id for update;
  if not found then raise exception 'Pesanan tidak ditemukan.' using errcode = 'P0001'; end if;
  if v_o.status <> 'confirmed' then
    raise exception 'Pesanan ini sudah selesai atau dibatalkan.' using errcode = 'P0001';
  end if;
  if v_o.due_date > public.business_today() then
    raise exception 'Pesanan ini untuk tanggal %. Ubah tanggalnya dulu bila diambil lebih awal.',
      to_char(v_o.due_date, 'DD-MM-YYYY') using errcode = 'P0001';
  end if;
  select sum(i.qty * p.price), sum(i.qty) into v_base, v_units
  from public.special_order_items i join public.products p on p.id = i.product_id where i.order_id = p_order_id;

  insert into public.sales (business_id, channel, total, created_by, payment_method, customer_name, special_order_id)
  values (p_business_id, 'whatsapp', v_o.total_price, p_user_id, p_payment_method, v_o.customer_name, v_o.id)
  returning id into v_sale;
  for v_i in
    select i.product_id, i.qty, p.price, p.stock
    from public.special_order_items i join public.products p on p.id = i.product_id
    where i.order_id = p_order_id order by i.product_id for update of p
  loop
    v_short := v_short or v_i.stock < v_i.qty;
    insert into public.sale_items (business_id, sale_id, product_id, qty, price)
    values (p_business_id, v_sale, v_i.product_id, v_i.qty,
            round(case when v_base > 0 then v_o.total_price * v_i.price / v_base
                       else v_o.total_price / v_units end, 2));
    update public.products set stock = stock - v_i.qty where id = v_i.product_id;
    insert into public.stock_movements (business_id, product_id, type, qty, note, created_by)
    values (p_business_id, v_i.product_id, 'out', v_i.qty, 'Pesanan khusus', p_user_id);
  end loop;
  update public.sales set stock_warning = v_short where id = v_sale;
  update public.special_orders set status = 'completed', sale_id = v_sale, updated_at = now() where id = p_order_id;
  return v_sale;
end;
$$;

-- =====================================================================
-- Rencana produksi & batas waktu persetujuan
-- =====================================================================

-- Tandai permintaan yang lewat batas waktu. Tidak pernah menyetujui otomatis.
create function public.expire_pending_actions(p_business_id uuid) returns integer
language plpgsql set search_path = ''
as $$
declare
  v_a record;
  v_n integer := 0;
begin
  for v_a in
    update public.pending_actions set status = 'expired', decided_at = now(),
           decision_note = 'Lewat batas waktu, tidak disetujui otomatis.'
    where business_id = p_business_id and status = 'pending' and expires_at <= now()
    returning id, run_id, action_type::text as action_type, payload
  loop
    v_n := v_n + 1;
    if v_a.action_type = 'approve_production_plan' then
      update public.production_plans set status = 'expired'
      where id = (v_a.payload->>'plan_id')::uuid and status = 'pending_approval';
    end if;
    update public.agent_runs set status = 'cancelled',
           error = 'Rencana tidak disetujui sampai batas waktu, jadi kedaluwarsa.'
    where id = v_a.run_id and status = 'awaiting_approval';
    insert into public.audit_logs (business_id, actor_type, actor_id, action, detail)
    values (p_business_id, 'agent', v_a.run_id, 'approval.expired',
            jsonb_build_object('pending_action_id', v_a.id, 'action_type', v_a.action_type));
  end loop;
  return v_n;
end;
$$;

-- Simpan rencana + itemnya. p_status 'draft' (disusun agent) atau 'approved' (pemilik mengisi sendiri).
-- p_items: [{product_id, forecast_qty, order_qty, leftover_qty, suggested_qty, final_qty?, basis}]
create function public.save_production_plan(
  p_business_id uuid, p_user_id uuid, p_run_id uuid, p_target_date date, p_status text,
  p_note text, p_context jsonb, p_items jsonb
) returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.lock_business_day(p_business_id);
  if p_status not in ('draft', 'approved') then raise exception 'status rencana tidak valid'; end if;
  if p_target_date < public.business_today() then
    raise exception 'Tanggal produksi sudah lewat.' using errcode = 'P0001';
  end if;
  if p_status = 'approved' then
    perform public.replace_pending_plans(p_business_id, null, p_target_date);
    update public.production_plans set status = 'superseded'
    where business_id = p_business_id and target_date = p_target_date and status = 'approved';
  end if;
  insert into public.production_plans (business_id, target_date, status, note, context, created_by_agent_run,
                                       created_by, approved_by, approved_at)
  values (p_business_id, p_target_date, p_status::public.plan_status, p_note, coalesce(p_context, '{}'), p_run_id,
          p_user_id, case when p_status = 'approved' then p_user_id end, case when p_status = 'approved' then now() end)
  returning id into v_id;
  insert into public.production_plan_items (business_id, plan_id, product_id, forecast_qty, order_qty, leftover_qty,
                                            suggested_qty, final_qty, basis)
  select p_business_id, v_id, p.id, (e->>'forecast_qty')::int, (e->>'order_qty')::int, (e->>'leftover_qty')::int,
         (e->>'suggested_qty')::int, case when p_status = 'approved' then (e->>'final_qty')::int end,
         coalesce(e->'basis', '{}')
  from jsonb_array_elements(p_items) e
  join public.products p on p.id = (e->>'product_id')::uuid and p.business_id = p_business_id and p.is_produced;
  if (select count(*) from public.production_plan_items where plan_id = v_id) <> jsonb_array_length(p_items) then
    raise exception 'Ada produk rencana yang tidak dikenal.' using errcode = 'P0001';
  end if;
  return v_id;
end;
$$;

-- Ajukan draf rencana ke pemilik: rencana, permintaan persetujuan, dan batas waktunya dibuat sekaligus.
create function public.submit_production_plan(
  p_business_id uuid, p_run_id uuid, p_plan_id uuid, p_payload jsonb, p_reason text
) returns jsonb
language plpgsql set search_path = ''
as $$
declare
  v_plan public.production_plans;
  v_deadline time;
  v_expires timestamptz;
  v_action uuid;
begin
  perform public.lock_business_day(p_business_id);
  select * into v_plan from public.production_plans where id = p_plan_id and business_id = p_business_id for update;
  if not found or v_plan.status <> 'draft' then
    raise exception 'Draf rencana tidak ditemukan atau sudah diajukan.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.pending_actions a join public.production_plans p
               on p.id = (a.payload->>'plan_id')::uuid
             where a.run_id = p_run_id and a.status = 'pending' and p.target_date = v_plan.target_date) then
    raise exception 'Rencana untuk tanggal itu sudah diajukan dalam instruksi ini.' using errcode = 'P0001';
  end if;
  perform public.replace_pending_plans(p_business_id, p_run_id, v_plan.target_date);

  select plan_deadline into v_deadline from public.businesses where id = p_business_id;
  v_expires := (v_plan.target_date + v_deadline) at time zone public.business_tz();
  -- Rencana susulan untuk hari ini: berlaku sampai akhir hari
  if v_expires <= now() then
    v_expires := (v_plan.target_date + 1)::timestamp at time zone public.business_tz();
  end if;
  if v_expires <= now() then raise exception 'Tanggal produksi sudah lewat.' using errcode = 'P0001'; end if;

  insert into public.pending_actions (run_id, business_id, action_type, payload, reason_from_agent, expires_at)
  values (p_run_id, p_business_id, 'approve_production_plan', p_payload, p_reason, v_expires)
  returning id into v_action;
  update public.production_plans set status = 'pending_approval' where id = p_plan_id;
  return jsonb_build_object('id', v_action, 'status', 'pending', 'expires_at', v_expires);
end;
$$;

-- Rencana baru menggantikan permintaan lama untuk tanggal yang sama, jadi pemilik tidak melihat dua rencana.
create function public.replace_pending_plans(p_business_id uuid, p_run_id uuid, p_target_date date) returns void
language plpgsql set search_path = ''
as $$
declare
  v_plan record;
begin
  for v_plan in
    update public.production_plans set status = 'superseded'
    where business_id = p_business_id and target_date = p_target_date and status = 'pending_approval'
    returning id, created_by_agent_run
  loop
    update public.pending_actions set status = 'expired', decided_at = now(),
           decision_note = 'Diganti rencana yang lebih baru.'
    where business_id = p_business_id and status = 'pending' and payload->>'plan_id' = v_plan.id::text;
    update public.agent_runs set status = 'cancelled', error = 'Diganti rencana yang lebih baru.'
    where id = v_plan.created_by_agent_run and id is distinct from p_run_id and status = 'awaiting_approval';
  end loop;
end;
$$;

-- Setujui rencana, dengan jumlah yang mungkin sudah dikoreksi pemilik.
-- p_final: {"<product_id>": 40, ...}; produk yang tidak disebut memakai jumlah saran.
create function public.approve_production_plan(
  p_business_id uuid, p_user_id uuid, p_plan_id uuid, p_final jsonb
) returns jsonb
language plpgsql set search_path = ''
as $$
declare
  v_plan public.production_plans;
begin
  perform public.lock_business_day(p_business_id);
  select * into v_plan from public.production_plans where id = p_plan_id and business_id = p_business_id for update;
  if not found then raise exception 'Rencana tidak ditemukan.' using errcode = 'P0001'; end if;
  if v_plan.status <> 'pending_approval' then
    raise exception 'Rencana ini tidak lagi menunggu persetujuan.' using errcode = 'P0001';
  end if;
  if v_plan.target_date < public.business_today() then
    raise exception 'Tanggal produksi sudah lewat.' using errcode = 'P0001';
  end if;
  update public.production_plans set status = 'superseded'
  where business_id = p_business_id and target_date = v_plan.target_date and status = 'approved';
  update public.production_plan_items set final_qty = coalesce((p_final->>(product_id::text))::int, suggested_qty)
  where plan_id = p_plan_id;
  update public.production_plans set status = 'approved', approved_by = p_user_id, approved_at = now()
  where id = p_plan_id;
  return (
    select jsonb_build_object(
      'plan_id', p_plan_id, 'target_date', v_plan.target_date, 'total', sum(i.final_qty),
      'items', jsonb_agg(jsonb_build_object('product_id', p.id, 'name', p.name, 'unit', p.unit,
                 'suggested_qty', i.suggested_qty, 'final_qty', i.final_qty) order by p.category, p.name),
      'changed_by_owner', count(*) filter (where i.final_qty <> i.suggested_qty))
    from public.production_plan_items i join public.products p on p.id = i.product_id where i.plan_id = p_plan_id);
end;
$$;

-- =====================================================================
-- Analitik: penjualan sah saja; produk buatan harian tidak dihitung sebagai "stok kritis"
-- (setelah tutup hari stoknya wajar 0, dan jumlahnya diatur lewat rencana produksi).
-- =====================================================================
create or replace function public.analytics_summary(p_business_id uuid, p_days integer default 7)
returns jsonb
language sql stable
set search_path = ''
as $$
  with bounds as (
    select public.period_start(p_days) as cur_start,
           public.period_start(p_days, p_days) as prev_start
  ),
  s as (
    select
      sum(total) filter (where created_at >= b.cur_start)                               as rev_cur,
      sum(total) filter (where created_at >= b.prev_start and created_at < b.cur_start) as rev_prev,
      count(*)   filter (where created_at >= b.cur_start)                               as tx_cur,
      count(*)   filter (where created_at >= b.prev_start and created_at < b.cur_start) as tx_prev
    from public.valid_sales, bounds b
    where business_id = p_business_id and created_at >= b.prev_start
  ),
  u as (
    select
      coalesce(sum(i.qty) filter (where s.created_at >= b.cur_start), 0)                               as units_cur,
      coalesce(sum(i.qty) filter (where s.created_at >= b.prev_start and s.created_at < b.cur_start), 0) as units_prev
    from public.sale_items i
    join public.valid_sales s on s.id = i.sale_id, bounds b
    where s.business_id = p_business_id and s.created_at >= b.prev_start
  )
  select jsonb_build_object(
    'days', p_days,
    'period_start', (select cur_start from bounds),
    'revenue', coalesce(s.rev_cur, 0),
    'revenue_prev', coalesce(s.rev_prev, 0),
    'transactions', s.tx_cur,
    'transactions_prev', s.tx_prev,
    'units', u.units_cur,
    'units_prev', u.units_prev,
    'avg_ticket', case when s.tx_cur > 0 then round(s.rev_cur / s.tx_cur) else 0 end,
    'critical_stock', (select count(*) from public.products
                       where business_id = p_business_id and is_active and not is_produced and stock <= min_stock),
    'out_of_stock', (select count(*) from public.products
                     where business_id = p_business_id and is_active and not is_produced and stock <= 0)
  )
  from s, u;
$$;

create or replace function public.analytics_trend(p_business_id uuid, p_days integer default 30)
returns table (day date, revenue numeric, transactions bigint)
language sql stable
set search_path = ''
as $$
  with days as (
    select generate_series(
      (now() at time zone public.business_tz())::date - (p_days - 1),
      (now() at time zone public.business_tz())::date,
      interval '1 day'
    )::date as day
  ),
  agg as (
    select (created_at at time zone public.business_tz())::date as day,
           sum(total) as revenue, count(*) as transactions
    from public.valid_sales
    where business_id = p_business_id and created_at >= public.period_start(p_days)
    group by 1
  )
  select d.day, coalesce(a.revenue, 0), coalesce(a.transactions, 0)
  from days d left join agg a using (day)
  order by d.day;
$$;

create or replace function public.analytics_top_products(
  p_business_id uuid, p_days integer default 7, p_limit integer default 5, p_order text default 'desc'
)
returns table (product_id uuid, sku text, name text, category text, stock integer, min_stock integer,
               units bigint, revenue numeric, units_prev bigint)
language sql stable
set search_path = ''
as $$
  with sold as (
    select i.product_id,
           sum(i.qty) filter (where s.created_at >= public.period_start(p_days))           as units,
           sum(i.qty * i.price) filter (where s.created_at >= public.period_start(p_days)) as revenue,
           sum(i.qty) filter (where s.created_at < public.period_start(p_days))            as units_prev
    from public.sale_items i
    join public.valid_sales s on s.id = i.sale_id
    where s.business_id = p_business_id and s.created_at >= public.period_start(p_days, p_days)
    group by i.product_id
  )
  select p.id, p.sku, p.name, p.category, p.stock, p.min_stock,
         coalesce(so.units, 0), coalesce(so.revenue, 0), coalesce(so.units_prev, 0)
  from public.products p
  left join sold so on so.product_id = p.id
  where p.business_id = p_business_id and p.is_active
  order by
    case when p_order = 'asc' then coalesce(so.revenue, 0) end asc,
    case when p_order <> 'asc' then coalesce(so.revenue, 0) end desc,
    p.name
  limit least(greatest(p_limit, 1), 50);
$$;

create or replace function public.analytics_by_category(p_business_id uuid, p_days integer default 30)
returns table (category text, units bigint, revenue numeric)
language sql stable
set search_path = ''
as $$
  select p.category, sum(i.qty), sum(i.qty * i.price)
  from public.sale_items i
  join public.valid_sales s on s.id = i.sale_id
  join public.products p on p.id = i.product_id
  where s.business_id = p_business_id and s.created_at >= public.period_start(p_days)
  group by p.category
  order by 3 desc;
$$;

create or replace function public.analytics_by_area(p_business_id uuid, p_days integer default 90)
returns table (area text, lat double precision, lng double precision, customers bigint,
               active_customers bigint, transactions bigint, revenue numeric)
language sql stable
set search_path = ''
as $$
  with c as (
    select coalesce(nullif(trim(area), ''), 'Tanpa area') as area, id, lat, lng
    from public.customers
    where business_id = p_business_id
  ),
  s as (
    select customer_id, count(*) as tx, sum(total) as revenue
    from public.valid_sales
    where business_id = p_business_id and customer_id is not null
      and created_at >= public.period_start(p_days)
    group by customer_id
  )
  select c.area, avg(c.lat), avg(c.lng), count(*),
         count(s.customer_id), coalesce(sum(s.tx), 0), coalesce(sum(s.revenue), 0)
  from c left join s on s.customer_id = c.id
  group by c.area
  order by 7 desc;
$$;

create or replace function public.product_sales_series(p_business_id uuid, p_days integer default 30)
returns table (product_id uuid, sku text, name text, category text, stock integer, min_stock integer,
               price numeric, cost numeric, daily_units integer[], days_since_last_sale integer)
language sql stable
set search_path = ''
as $$
  with days as (
    select generate_series(
      (now() at time zone public.business_tz())::date - (p_days - 1),
      (now() at time zone public.business_tz())::date,
      interval '1 day'
    )::date as day
  ),
  daily as (
    select i.product_id, (s.created_at at time zone public.business_tz())::date as day, sum(i.qty)::int as units
    from public.sale_items i
    join public.valid_sales s on s.id = i.sale_id
    where s.business_id = p_business_id and s.created_at >= public.period_start(p_days)
    group by 1, 2
  ),
  last_sale as (
    select i.product_id, max(s.created_at) as last_at
    from public.sale_items i
    join public.valid_sales s on s.id = i.sale_id
    where s.business_id = p_business_id
    group by i.product_id
  )
  select p.id, p.sku, p.name, p.category, p.stock, p.min_stock, p.price, p.cost,
         (select array_agg(coalesce(d.units, 0) order by ds.day)
            from days ds left join daily d on d.product_id = p.id and d.day = ds.day),
         ((now() at time zone public.business_tz())::date
            - (ls.last_at at time zone public.business_tz())::date)
  from public.products p
  left join last_sale ls on ls.product_id = p.id
  where p.business_id = p_business_id and p.is_active and not p.is_raw_material
  order by p.name;
$$;

create or replace function public.analytics_stockout(p_business_id uuid, p_days integer default 14)
returns table (product_id uuid, sku text, name text, unit text, stock integer, min_stock integer,
               avg_daily numeric, days_left numeric, last_sold_at timestamptz, status text,
               is_raw_material boolean)
language sql stable
set search_path = ''
as $$
  with sold as (
    select i.product_id, sum(i.qty) as units
    from public.sale_items i
    join public.valid_sales s on s.id = i.sale_id
    where s.business_id = p_business_id and s.created_at >= public.period_start(p_days)
    group by i.product_id
  ),
  used as (
    select m.product_id, sum(m.qty) as units, max(m.created_at) as last_at
    from public.stock_movements m
    join public.products p on p.id = m.product_id and p.is_raw_material
    where m.business_id = p_business_id and m.type = 'out'
      and m.created_at >= public.period_start(p_days)
    group by m.product_id
  ),
  last_sale as (
    select i.product_id, max(s.created_at) as last_sold_at
    from public.sale_items i
    join public.valid_sales s on s.id = i.sale_id
    where s.business_id = p_business_id
    group by i.product_id
  ),
  base as (
    select p.*,
           case when p.is_raw_material then coalesce(u.units, 0) else coalesce(so.units, 0) end as units,
           case when p.is_raw_material then u.last_at else ls.last_sold_at end as last_at
    from public.products p
    left join sold so on so.product_id = p.id
    left join used u on u.product_id = p.id
    left join last_sale ls on ls.product_id = p.id
    where p.business_id = p_business_id and p.is_active and not p.is_produced
  )
  select b.id, b.sku, b.name, b.unit, b.stock, b.min_stock,
         round(b.units::numeric / p_days, 2) as avg_daily,
         case when b.units = 0 then null else round(b.stock / (b.units::numeric / p_days), 1) end as days_left,
         b.last_at,
         case when b.stock <= 0 then 'habis'
              when b.stock <= b.min_stock then 'kritis'
              when b.units > 0 and b.stock / (b.units::numeric / p_days) <= 3 then 'segera_habis'
              else 'aman' end as status,
         b.is_raw_material
  from base b
  order by (b.stock <= 0) desc,
           case when b.units = 0 then null else b.stock / (b.units::numeric / p_days) end asc nulls last,
           b.name;
$$;
-- ---------- Hanya backend (service_role) yang boleh memanggil ----------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'business_today', 'lock_business_day', 'create_sale', 'void_sale', 'record_production', 'void_production',
      'unclosed_day', 'close_day', 'reopen_day', 'production_daily', 'save_special_order', 'complete_special_order',
      'expire_pending_actions', 'save_production_plan', 'approve_production_plan',
      'submit_production_plan', 'replace_pending_plans')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end;
$$;

commit;
