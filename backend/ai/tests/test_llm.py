"""Uji ketahanan klien Gemini: retry saat sibuk dan beralih ke model cadangan (tanpa jaringan)."""

import asyncio

import httpx
import pytest

from app.agent import llm as llm_mod
from app.agent.llm import GeminiClient, LLMError

OK = {"candidates": [{"content": {"role": "model", "parts": [{"text": "halo"}]}}]}


def run_with(monkeypatch, handler, fallback="model-cadangan"):
    seen: list[str] = []

    def transport(request: httpx.Request) -> httpx.Response:
        model = request.url.path.split("/")[-1].split(":")[0]
        seen.append(model)
        assert request.headers["x-goog-api-key"] == "kunci"  # kunci di header, bukan URL
        assert "kunci" not in str(request.url)
        return handler(model, len(seen))

    real = httpx.AsyncClient
    monkeypatch.setattr(llm_mod.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(transport)))

    async def no_sleep(_s):
        return None

    monkeypatch.setattr(llm_mod.asyncio, "sleep", no_sleep)
    client = GeminiClient("kunci", "model-utama", fallback)
    return asyncio.run(client.generate("sistem", [{"role": "user", "parts": [{"text": "hai"}]}])), seen


def test_retry_then_success(monkeypatch):
    res, seen = run_with(monkeypatch, lambda m, n: httpx.Response(503) if n < 2 else httpx.Response(200, json=OK))
    assert res.text == "halo" and seen == ["model-utama", "model-utama"]


def test_fallback_when_primary_busy(monkeypatch):
    res, seen = run_with(
        monkeypatch, lambda m, n: httpx.Response(503) if m == "model-utama" else httpx.Response(200, json=OK)
    )
    assert res.text == "halo"
    assert seen == ["model-utama"] * 3 + ["model-cadangan"]


def test_auth_error_does_not_fallback(monkeypatch):
    with pytest.raises(LLMError, match="API key"):
        run_with(monkeypatch, lambda m, n: httpx.Response(403))


def test_both_busy_gives_clear_message(monkeypatch):
    with pytest.raises(LLMError, match="sibuk"):
        run_with(monkeypatch, lambda m, n: httpx.Response(503))
