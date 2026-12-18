"""Uji agent loop dengan LLM tiruan (skenario tetap), API internal palsu, dan store di memori."""

import asyncio
import json
from typing import Any

from app.agent.internal_api import ToolError
from app.agent.llm import LLMError, LLMResult, parse_content
from app.agent.loop import MAX_TOOL_CALLS, Agent, ResumeError

CTX = {
    "business_id": "biz-1",
    "user_id": "user-1",
    "user_name": "Sari",
    "business_name": "Hugo Rumah Arem Arem",
    "business_city": "Bontang",
    "instruction": "Kenapa penjualan minggu ini turun?",
}


def call(name: str, args: dict[str, Any] | None = None, text: str = "") -> LLMResult:
    parts: list[dict[str, Any]] = [{"text": text}] if text else []
    parts.append({"functionCall": {"name": name, "args": args or {}}})
    return parse_content({"role": "model", "parts": parts})


def say(text: str) -> LLMResult:
    return parse_content({"role": "model", "parts": [{"text": text}]})


PLAN = say(
    json.dumps(
        {
            "steps": [
                {"step": 1, "goal": "Cek omzet", "tool": "get_sales_summary"},
                {"step": 2, "goal": "Cek stok", "tool": "get_stock_levels"},
            ]
        }
    )
)


class ScriptedLLM:
    def __init__(self, script: list[LLMResult | Exception]) -> None:
        self.script = list(script)
        self.calls: list[dict[str, Any]] = []

    async def generate(self, system, contents, tools=None, mode="AUTO", json_schema=None) -> LLMResult:
        self.calls.append({"contents": json.loads(json.dumps(contents)), "mode": mode, "schema": bool(json_schema)})
        item = self.script.pop(0) if self.script else say("Selesai.")
        if isinstance(item, Exception):
            raise item
        return item


class FakeApi:
    def __init__(self) -> None:
        self.posts: list[tuple[str, dict[str, Any]]] = []
        self.pa = 0

    async def get(self, path, params=None):
        if path == "/sales-summary":
            return {"revenue": 9679000, "revenue_prev": 15707000, "revenue_change_pct": -38.4}
        if path == "/stock-levels":
            return {"products": [{"product_id": "p-amplang", "name": "Amplang", "stock": 0, "min_stock": 20}]}
        if path == "/suppliers":
            return {"suppliers": [{"supplier_id": "s-1", "name": "UD Amplang", "products": []}]}
        raise ToolError(f"path tidak dikenal {path}")

    async def post(self, path, body):
        self.posts.append((path, body))
        if path == "/purchase-orders":
            total = sum(i["qty"] for i in body["items"]) * 18000
            return {"po_id": f"po-{len(self.posts)}", "status": "draft", "total": total}
        if path == "/reports":
            return {"report_id": "rep-1", "title": "Laporan Penjualan & Stok 7 Hari", "files": []}
        if path == "/pending-actions":
            self.pa += 1
            return {
                "pending_action_id": f"pa-{self.pa}",
                "status": "pending",
                "action_type": body["action_type"],
                "payload": {"po_id": body.get("po_id")},
            }
        raise ToolError("tidak dikenal")


class MemStore:
    def __init__(self) -> None:
        self.runs: dict[str, dict[str, Any]] = {}
        self.steps: list[dict[str, Any]] = []

    async def create_run(self, business_id, user_id, instruction):
        rid = f"run-{len(self.runs) + 1}"
        self.runs[rid] = {"id": rid, "business_id": business_id, "status": "planning", "state": None}
        return rid

    async def get_run(self, run_id):
        r = self.runs.get(run_id)
        return json.loads(json.dumps(r)) if r else None  # salinan, seperti membaca ulang dari DB

    async def update_run(self, run_id, **fields):
        self.runs[run_id].update(json.loads(json.dumps(fields)))

    async def add_step(self, run, idx, type_, **fields):
        assert all(s["idx"] != idx for s in self.steps if s["run_id"] == run["id"]), "idx duplikat"
        self.steps.append({"run_id": run["id"], "idx": idx, "type": type_, **fields})


def make(script):
    store, llm, api = MemStore(), ScriptedLLM(script), FakeApi()
    agent = Agent(store, llm_factory=lambda: llm, api_factory=lambda b, r: api)
    return agent, store, llm, api


async def settle(agent: Agent) -> None:
    while agent.tasks:
        await asyncio.gather(*list(agent.tasks))


def types(store: MemStore) -> list[str]:
    return [s["type"] + (f":{s.get('tool_name')}" if s.get("tool_name") else "") for s in store.steps]


def test_full_flow_reject_then_approve():
    script = [
        PLAN,
        call("get_sales_summary", {"period_days": 7}),
        call("get_stock_levels", {"filter": "critical"}),
        call("update_plan", {"reason": "Penyebab utama: Amplang habis", "steps": ["Buat draf PO", "Ajukan PO"]}),
        call("create_draft_po", {"supplier_id": "s-1", "items": [{"product_id": "p-amplang", "qty": 60}]}),
        call(
            "request_send_po",
            {"po_id": "po-1", "reason": "Stok Amplang 0, laku 6/hari"},
            text="Omzet turun 38,4% karena Amplang habis.",
        ),
        # setelah ditolak (budget) → draf lebih kecil → ajukan lagi
        call("create_draft_po", {"supplier_id": "s-1", "items": [{"product_id": "p-amplang", "qty": 27}]}),
        call("request_send_po", {"po_id": "po-3", "reason": "Disesuaikan budget Rp500.000"}),
        say("- Temuan: omzet turun 38,4%.\n- Tindakan: PO dikirim."),
    ]

    async def scenario():
        agent, store, llm, api = make(script)
        rid = await agent.start(CTX)
        await settle(agent)
        run = store.runs[rid]
        assert run["status"] == "awaiting_approval"
        assert run["summary"] == "Omzet turun 38,4% karena Amplang habis."
        assert run["plan"][0]["goal"] == "Buat draf PO"  # rencana direvisi (ADAPT)
        assert llm.calls[0]["schema"] is True  # langkah PLAN memakai skema JSON

        try:
            await agent.resume(rid, "pa-x", "approved", None, None)
            raise AssertionError("harus ditolak")
        except ResumeError as e:
            assert e.status == 409

        assert await agent.resume(rid, "pa-1", "rejected", "Budget maksimal Rp500.000", None) == "resumed"
        await settle(agent)
        # hasil penolakan diteruskan ke LLM sebagai functionResponse
        last_user = [c for c in llm.calls[6]["contents"] if c["role"] == "user"][-1]
        fr = last_user["parts"][0]["functionResponse"]
        assert fr["name"] == "request_send_po" and fr["response"]["status"] == "rejected"
        assert fr["response"]["owner_note"] == "Budget maksimal Rp500.000"
        assert store.runs[rid]["status"] == "awaiting_approval"

        await agent.resume(rid, "pa-2", "approved", None, {"sent": True})
        await settle(agent)
        run = store.runs[rid]
        assert run["status"] == "completed", run
        assert "omzet turun 38,4%" in run["summary"]
        t = types(store)
        assert t[0] == "plan"
        assert t.count("approval_request:request_send_po") == 2
        assert t[-1] == "final"
        assert [s["idx"] for s in store.steps] == list(range(len(store.steps)))
        final = store.steps[-1]["output"]
        assert {a["type"] for a in final["artifacts"]} == {"po", "pending_action"}
        assert [p for p, _ in api.posts].count("/pending-actions") == 2

    asyncio.run(scenario())


def test_invalid_args_returned_to_llm():
    script = [PLAN, call("get_top_products", {"limit": 999}), say("Selesai.")]

    async def scenario():
        agent, store, llm, _ = make(script)
        rid = await agent.start(CTX)
        await settle(agent)
        result = next(s for s in store.steps if s["type"] == "tool_result")
        assert result["status"] == "error" and "Argumen tidak valid" in result["output"]["error"]
        assert store.runs[rid]["status"] == "completed"

    asyncio.run(scenario())


def test_tool_call_limit_forces_final():
    script = [PLAN] + [call("get_sales_summary", {"period_days": d}) for d in range(1, 13)]

    async def scenario():
        agent, store, llm, _ = make(script)
        rid = await agent.start(CTX)
        await settle(agent)
        assert sum(1 for s in store.steps if s["type"] == "tool_call") == MAX_TOOL_CALLS
        assert llm.calls[-1]["mode"] == "NONE"  # setelah batas, LLM dipaksa menjawab tanpa tool
        assert store.runs[rid]["status"] == "completed"

    asyncio.run(scenario())


def test_llm_error_marks_run_failed():
    script = [PLAN, call("get_sales_summary"), LLMError("Kuota LLM habis atau terlalu banyak permintaan.")]

    async def scenario():
        agent, store, _, _ = make(script)
        rid = await agent.start(CTX)
        await settle(agent)
        run = store.runs[rid]
        assert run["status"] == "failed"
        assert run["error"] == "Kuota LLM habis atau terlalu banyak permintaan."
        assert store.steps[-1]["type"] == "final" and store.steps[-1]["status"] == "error"

    asyncio.run(scenario())


def test_unknown_tool_and_plan_fallback():
    script = [say("bukan json"), call("hapus_semua_data"), say("Tidak bisa.")]

    async def scenario():
        agent, store, llm, _ = make(script)
        rid = await agent.start(CTX)
        await settle(agent)
        assert store.runs[rid]["plan"][0]["goal"] == CTX["instruction"]
        last_user = [c for c in llm.calls[-1]["contents"] if c["role"] == "user"][-1]
        assert "tidak tersedia" in last_user["parts"][0]["functionResponse"]["response"]["error"]

    asyncio.run(scenario())


def test_report_is_an_artifact_and_nulls_are_ignored():
    script = [
        PLAN,
        # Gemini kadang mengisi argumen opsional dengan null → dianggap tidak diisi (bukan error)
        call("generate_report", {"period_days": 7, "extra": None}),
        say("- Temuan: laporan mingguan sudah dibuat."),
    ]
    agent, store, _llm, api = make(script)

    async def go():
        rid = await agent.start(CTX)
        await settle(agent)
        return rid

    rid = asyncio.run(go())
    run = store.runs[rid]
    assert run["status"] == "completed", run
    assert api.posts == [("/reports", {"period_days": 7})]
    final = [s for s in store.steps if s["type"] == "final"][-1]
    assert {"type": "report", "id": "rep-1", "status": "draft"} in final["output"]["artifacts"]
