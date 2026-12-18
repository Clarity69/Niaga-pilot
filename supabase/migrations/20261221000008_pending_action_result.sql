-- =====================================================================
-- Hasil eksekusi aksi kritis (F8): ringkasan hasil (mis. respons webhook, harga baru)
-- atau pesan kegagalan. Ditampilkan di riwayat Pusat Persetujuan dan diteruskan ke agent.
-- =====================================================================
alter table public.pending_actions add column result jsonb;
alter table public.pending_actions add column executed_at timestamptz;
