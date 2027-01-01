"""Konfigurasi AI service dari environment variable (divalidasi pydantic)."""

from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # LLM sebagai otak perencana agent. Nama model diatur lewat env, bukan di-hardcode.
    llm_api_key: str | None = None
    # "simulasi" = langkah tetap tanpa LLM, untuk mencoba alur tanpa API key. Selalu diberi label di aplikasi
    # dan tidak pernah dipakai diam-diam sebagai pengganti LLM yang gagal.
    llm_provider: Literal["gemini", "simulasi"] = "gemini"
    llm_model: str = "gemini-3.6-flash"
    # Dipakai otomatis saat model utama sibuk (503) atau kuotanya habis (429). Kosongkan untuk mematikan.
    llm_fallback_model: str | None = "gemini-3.5-flash-lite"
    # Anggaran "thinking" Gemini (token). Kosong = bawaan model.
    llm_thinking_budget: int | None = None
    llm_timeout_s: float = 45.0

    # Supabase hanya dipakai untuk menulis log agent_runs/agent_steps (AGENT.md §3).
    supabase_url: str | None = None
    supabase_service_role_key: str | None = None

    # Data bisnis dibaca/ditulis lewat endpoint internal Express.
    api_internal_url: str = "http://localhost:4000"
    internal_token: str | None = None

    # Tool lama (supplier, PO, promo, harga, klasifikasi, area) di luar alur inti rencana produksi.
    legacy_features: bool = False


settings = Settings()
