"""Konfigurasi AI service dari environment variable (divalidasi pydantic)."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # LLM sebagai otak perencana agent. Nama model diatur lewat env, bukan di-hardcode.
    llm_api_key: str | None = None
    llm_model: str = "gemini-2.5-flash"
    # Dipakai otomatis saat model utama sibuk (503) atau kuotanya habis (429). Kosongkan untuk mematikan.
    llm_fallback_model: str | None = "gemini-2.5-flash-lite"
    # Anggaran "thinking" Gemini 2.5 (token). Kosong = bawaan model; 0 = nonaktif (paling cepat).
    llm_thinking_budget: int | None = None
    llm_timeout_s: float = 45.0

    # Supabase hanya dipakai untuk menulis log agent_runs/agent_steps (AGENT.md §3).
    supabase_url: str | None = None
    supabase_service_role_key: str | None = None

    # Data bisnis dibaca/ditulis lewat endpoint internal Express.
    api_internal_url: str = "http://localhost:4000"
    internal_token: str | None = None


settings = Settings()
