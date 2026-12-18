-- =====================================================================
-- State agent untuk RESUME setelah approval (F7).
-- `state` menyimpan transkrip percakapan LLM (pesan, panggilan tool, hasil) dan panggilan tool
-- kritis yang sedang menunggu keputusan. Ditulis oleh AI service (service_role).
-- Isinya hanya data bisnis milik usaha itu sendiri, sehingga aman terbaca lewat RLS yang sama.
-- =====================================================================
alter table public.agent_runs add column state jsonb;

-- Cek cepat "masih ada run aktif?" sebelum memulai run baru (satu run aktif per usaha).
create index agent_runs_business_status_idx on public.agent_runs (business_id, status);
