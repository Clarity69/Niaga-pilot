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
