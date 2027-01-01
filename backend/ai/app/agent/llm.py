"""Lapisan tipis LLM dengan function calling.

Transkrip disimpan dalam format `contents` Gemini ({role, parts}) agar bisa dilanjutkan setelah
approval (termasuk `thoughtSignature` yang harus dikembalikan apa adanya). Provider lain cukup
mengimplementasikan `LLMClient.generate` dan menerjemahkan format ini.
"""

import asyncio
import logging
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

import httpx

from ..config import settings

log = logging.getLogger(__name__)

Content = dict[str, Any]  # {"role": "user"|"model", "parts": [...]}


@dataclass
class FunctionCall:
    name: str
    args: dict[str, Any]
    id: str | None = None


@dataclass
class LLMResult:
    content: Content  # pesan model mentah, untuk ditambahkan ke transkrip
    text: str = ""
    calls: list[FunctionCall] = field(default_factory=list)


class LLMError(Exception):
    """Kesalahan LLM dengan pesan yang aman ditampilkan ke pengguna."""


class LLMClient(Protocol):
    async def generate(
        self,
        system: str,
        contents: list[Content],
        tools: list[dict[str, Any]] | None = None,
        mode: Literal["AUTO", "NONE"] = "AUTO",
        json_schema: dict[str, Any] | None = None,
    ) -> LLMResult: ...


def parse_content(content: Content) -> LLMResult:
    text_parts: list[str] = []
    calls: list[FunctionCall] = []
    for part in content.get("parts", []):
        if part.get("thought"):
            continue  # ringkasan pemikiran internal model tidak ditampilkan sebagai jawaban
        if "text" in part:
            text_parts.append(part["text"])
        if "functionCall" in part:
            fc = part["functionCall"]
            calls.append(FunctionCall(fc["name"], fc.get("args") or {}, fc.get("id")))
    return LLMResult(content=content, text="".join(text_parts).strip(), calls=calls)


class GeminiClient:
    """Gemini API (generateContent) via REST. Kunci di header, bukan di URL, agar tidak masuk log."""

    BASE = "https://generativelanguage.googleapis.com/v1beta/models"

    def __init__(self, api_key: str, model: str, fallback_model: str | None = None) -> None:
        self.api_key = api_key
        self.model = model
        self.fallback_model = fallback_model if fallback_model and fallback_model != model else None

    async def generate(self, system, contents, tools=None, mode="AUTO", json_schema=None) -> LLMResult:
        body: dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": contents,
            "generationConfig": {},
        }
        if tools:
            body["tools"] = [{"functionDeclarations": tools}]
            body["toolConfig"] = {"functionCallingConfig": {"mode": mode}}
        if json_schema:
            body["generationConfig"] |= {"responseMimeType": "application/json", "responseSchema": json_schema}
        if settings.llm_thinking_budget is not None:
            body["generationConfig"]["thinkingConfig"] = {"thinkingBudget": settings.llm_thinking_budget}

        async with httpx.AsyncClient(timeout=settings.llm_timeout_s) as client:
            try:
                return await self._call(client, self.model, body, attempts=3)
            except _Busy as busy:
                if not self.fallback_model:
                    raise LLMError(str(busy)) from None
                # Model utama sibuk/kuota habis → model cadangan (kapasitas & kuota terpisah)
                log.warning("Model %s sibuk (%s); beralih ke %s", self.model, busy, self.fallback_model)
                try:
                    return await self._call(client, self.fallback_model, body, attempts=2)
                except _Busy as again:
                    raise LLMError(str(again)) from None

    async def _call(self, client: httpx.AsyncClient, model: str, body: dict[str, Any], attempts: int) -> LLMResult:
        url = f"{self.BASE}/{model}:generateContent"
        headers = {"x-goog-api-key": self.api_key, "Content-Type": "application/json"}
        last_err = ""
        for attempt in range(attempts):  # coba ulang untuk 429/5xx/timeout, jeda makin panjang
            if attempt:
                await asyncio.sleep(2.0 * 2 ** (attempt - 1))
            try:
                res = await client.post(url, headers=headers, json=body)
            except httpx.TimeoutException:
                last_err = "LLM tidak merespons tepat waktu."
                continue
            except httpx.TransportError:
                last_err = "Koneksi ke LLM terputus."
                continue
            if res.status_code == 200:
                data = res.json()
                cands = data.get("candidates") or []
                if not cands or "content" not in cands[0]:
                    reason = (cands[0].get("finishReason") if cands else None) or data.get("promptFeedback", {}).get(
                        "blockReason"
                    )
                    raise LLMError(f"LLM tidak memberikan jawaban (alasan: {reason or 'tidak diketahui'}).")
                content = cands[0]["content"]
                content.setdefault("role", "model")
                content.setdefault("parts", [])
                return parse_content(content)
            log.warning("Gemini %s HTTP %s: %s", model, res.status_code, res.text[:300])
            if res.status_code in (401, 403):
                raise LLMError("API key LLM tidak valid atau tidak punya akses ke model.")
            if res.status_code == 404:
                raise LLMError(f"Model LLM '{model}' tidak ditemukan. Periksa LLM_MODEL / LLM_FALLBACK_MODEL.")
            if res.status_code == 400:
                raise LLMError("Permintaan ke LLM ditolak (400). Lihat log AI service.")
            last_err = (
                "Kuota LLM habis atau terlalu banyak permintaan."
                if res.status_code == 429
                else f"Layanan LLM sedang sibuk ({res.status_code}). Coba lagi sebentar lagi."
            )
        raise _Busy(last_err or "Gagal menghubungi LLM.")


class _Busy(Exception):
    """Gagal sementara (429/5xx/timeout) setelah semua percobaan pada satu model."""


def default_llm() -> LLMClient:
    if settings.llm_provider == "simulasi":
        from .simulation import SimulatedLLM

        return SimulatedLLM()
    key = settings.llm_api_key
    if not key or key.startswith("your-"):
        raise LLMError("LLM_API_KEY belum diisi di backend/ai/.env. Rencana tetap bisa diisi sendiri di menu Produksi.")
    return GeminiClient(key, settings.llm_model, settings.llm_fallback_model)
