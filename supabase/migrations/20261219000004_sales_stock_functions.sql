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
