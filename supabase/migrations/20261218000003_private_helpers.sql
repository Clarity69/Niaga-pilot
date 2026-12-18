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
