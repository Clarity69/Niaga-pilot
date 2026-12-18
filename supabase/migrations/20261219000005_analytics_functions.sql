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
