"""Klien endpoint internal Express. Semua data bisnis dibaca/ditulis lewat sini (AGENT.md §3)."""

from typing import Any, Protocol

import httpx

from ..config import settings


class ToolError(Exception):
    """Kesalahan tool yang pesannya dikembalikan ke LLM (agar bisa memperbaiki langkahnya)."""


class InternalApi(Protocol):
    async def get(self, path: str, params: dict[str, Any] | None = None) -> Any: ...
    async def post(self, path: str, body: dict[str, Any]) -> Any: ...


class HttpInternalApi:
    def __init__(self, business_id: str, run_id: str) -> None:
        if not settings.internal_token:
            raise ToolError("INTERNAL_TOKEN belum dikonfigurasi pada AI service.")
        self.headers = {
            "X-Internal-Token": settings.internal_token,
            "X-Business-Id": business_id,
            "X-Agent-Run-Id": run_id,
        }

    async def _request(self, method: str, path: str, **kw: Any) -> Any:
        try:
            async with httpx.AsyncClient(base_url=settings.api_internal_url, timeout=18.0) as c:
                res = await c.request(method, f"/internal{path}", headers=self.headers, **kw)
        except httpx.HTTPError as e:
            raise ToolError(f"Backend tidak dapat dihubungi: {type(e).__name__}") from e
        if res.status_code >= 400:
            try:
                msg = res.json().get("error") or res.text
            except ValueError:
                msg = res.text
            raise ToolError(str(msg)[:500])
        return res.json()

    async def get(self, path: str, params: dict[str, Any] | None = None) -> Any:
        clean = {k: v for k, v in (params or {}).items() if v is not None}
        return await self._request("GET", path, params=clean)

    async def post(self, path: str, body: dict[str, Any]) -> Any:
        return await self._request("POST", path, json=body)
