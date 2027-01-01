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
