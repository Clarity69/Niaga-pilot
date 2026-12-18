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

    def __init__(self, api_key: str, model: str) -> None:
        self.api_key = api_key
        self.model = model

    async def generate(self, system, contents, tools=None, mode="AUTO", json_schema=None) -> LLMResult:
        body: dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": contents,
            "generationConfig": {"temperature": 0.2},
        }
        if tools:
            body["tools"] = [{"functionDeclarations": tools}]
            body["toolConfig"] = {"functionCallingConfig": {"mode": mode}}
        if json_schema:
            body["generationConfig"] |= {"responseMimeType": "application/json", "responseSchema": json_schema}
        if settings.llm_thinking_budget is not None:
            body["generationConfig"]["thinkingConfig"] = {"thinkingBudget": settings.llm_thinking_budget}

        url = f"{self.BASE}/{self.model}:generateContent"
        headers = {"x-goog-api-key": self.api_key, "Content-Type": "application/json"}
        last_err = ""
        async with httpx.AsyncClient(timeout=settings.llm_timeout_s) as client:
            for attempt in range(3):  # coba ulang untuk 429/5xx/timeout
                try:
                    res = await client.post(url, headers=headers, json=body)
                except httpx.TimeoutException:
                    last_err = "LLM tidak merespons tepat waktu."
                else:
                    if res.status_code == 200:
                        data = res.json()
                        cands = data.get("candidates") or []
                        if not cands or "content" not in cands[0]:
                            reason = (cands[0].get("finishReason") if cands else None) or data.get(
                                "promptFeedback", {}
                            ).get("blockReason")
                            raise LLMError(f"LLM tidak memberikan jawaban (alasan: {reason or 'tidak diketahui'}).")
                        content = cands[0]["content"]
                        content.setdefault("role", "model")
                        content.setdefault("parts", [])
                        return parse_content(content)
                    log.warning("Gemini HTTP %s: %s", res.status_code, res.text[:500])
                    if res.status_code in (400, 401, 403, 404):
                        if res.status_code in (401, 403):
                            raise LLMError("API key LLM tidak valid atau tidak punya akses ke model.")
                        if res.status_code == 404:
                            raise LLMError(f"Model LLM '{self.model}' tidak ditemukan. Periksa LLM_MODEL.")
                        raise LLMError("Permintaan ke LLM ditolak (400). Lihat log AI service.")
                    last_err = (
                        "Kuota LLM habis atau terlalu banyak permintaan."
                        if res.status_code == 429
                        else f"Layanan LLM sedang bermasalah ({res.status_code})."
                    )
                await asyncio.sleep(1.5 * (attempt + 1))
        raise LLMError(last_err or "Gagal menghubungi LLM.")


def default_llm() -> LLMClient:
    key = settings.llm_api_key
    if not key or key.startswith("your-"):
        raise LLMError("LLM_API_KEY belum diisi pada AI service.")
    return GeminiClient(key, settings.llm_model)
