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
