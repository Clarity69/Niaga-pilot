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
