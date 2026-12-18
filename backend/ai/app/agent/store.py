"""Penyimpanan log agent (agent_runs, agent_steps) langsung ke Supabase — pengecualian yang
diizinkan AGENT.md §3 agar langkah agent tampil real-time di UI. Data bisnis tidak ditulis di sini."""

import asyncio
import logging
from typing import Any, Protocol

import httpx

from ..config import settings

log = logging.getLogger(__name__)


class RunStore(Protocol):
    async def create_run(self, business_id: str, user_id: str, instruction: str) -> str: ...
    async def get_run(self, run_id: str) -> dict[str, Any] | None: ...
    async def update_run(self, run_id: str, **fields: Any) -> None: ...
    async def add_step(self, run: dict[str, Any], idx: int, type_: str, **fields: Any) -> None: ...


class SupabaseRunStore:
    def __init__(self) -> None:
        key = settings.supabase_service_role_key
        if not settings.supabase_url or not key:
            raise RuntimeError("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum diisi pada AI service.")
        self.base = f"{settings.supabase_url.rstrip('/')}/rest/v1"
        self.headers = {"apikey": key, "Content-Type": "application/json"}
        if key.startswith("eyJ"):  # key JWT lama juga dikirim sebagai Bearer; sb_secret_ cukup di apikey
            self.headers["Authorization"] = f"Bearer {key}"
        self._client: httpx.AsyncClient | None = None

    def _http(self) -> httpx.AsyncClient:
        # Satu klien per proses: koneksi TLS dipakai ulang (lebih cepat & tahan jaringan lambat).
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=10.0))
        return self._client

    async def _req(self, method: str, path: str, ok_conflict: bool = False, **kw: Any) -> Any:
        headers = {**self.headers, **kw.pop("headers", {})}
        res: httpx.Response | None = None
        for attempt in range(3):
            try:
                res = await self._http().request(method, f"{self.base}{path}", headers=headers, **kw)
                break
            except httpx.TransportError as e:  # gangguan jaringan: coba ulang
                log.warning("Supabase %s %s gagal (%s), percobaan %d", method, path, type(e).__name__, attempt + 1)
                if attempt == 2:
                    raise RuntimeError(f"Tidak dapat terhubung ke Supabase: {type(e).__name__}") from e
                await asyncio.sleep(1.0 * (attempt + 1))
        assert res is not None
        if ok_conflict and res.status_code == 409:
            return None  # sudah tersimpan oleh percobaan sebelumnya (idx unik per run)
        if res.status_code >= 400:
            raise RuntimeError(f"Supabase {method} {path} gagal: {res.status_code} {res.text[:300]}")
        return res.json() if res.content else None

    async def create_run(self, business_id: str, user_id: str, instruction: str) -> str:
        rows = await self._req(
            "POST",
            "/agent_runs",
            json={"business_id": business_id, "user_id": user_id, "instruction": instruction, "status": "planning"},
            headers={"Prefer": "return=representation"},
        )
        return rows[0]["id"]

    async def get_run(self, run_id: str) -> dict[str, Any] | None:
        rows = await self._req("GET", "/agent_runs", params={"id": f"eq.{run_id}", "select": "*"})
        return rows[0] if rows else None

    async def update_run(self, run_id: str, **fields: Any) -> None:
        await self._req("PATCH", "/agent_runs", params={"id": f"eq.{run_id}"}, json=fields)

    async def add_step(self, run: dict[str, Any], idx: int, type_: str, **fields: Any) -> None:
        await self._req(
            "POST",
            "/agent_steps",
            ok_conflict=True,
            json={"run_id": run["id"], "business_id": run["business_id"], "idx": idx, "type": type_, **fields},
        )
