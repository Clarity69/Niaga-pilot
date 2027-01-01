"""Uji agent loop dengan LLM tiruan (skenario tetap), API internal palsu, dan store di memori."""

import asyncio
import json
from typing import Any

import pytest

from app.agent.internal_api import ToolError
from app.agent.llm import LLMError, LLMResult, parse_content
from app.agent.loop import MAX_TOOL_CALLS, Agent, ResumeError
from app.agent.simulation import SimulatedLLM, intent, parse_rules
from app.agent.tools import CORE, active_tools
from app.config import settings

CTX = {
    "business_id": "biz-1",
    "user_id": "user-1",
    "user_name": "Sari",
    "business_name": "Warung Arem Bu Sari",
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
        if path == "/production-context":
            return {
                "target_date": "2027-01-04",
                "target_text": "Senin, 4 Januari 2027",
                "total": 30,
                "recorded_orders": [],
                "warnings": [],
                "products": [
                    {"product_id": "p-tuna", "name": "Arem Tuna Pedas Kemangi", "suggested_qty": 20},
                    {"product_id": "p-bukhari", "name": "Arem Bukhari", "suggested_qty": 10},
                ],
            }
        if path == "/suppliers":
            return {"suppliers": [{"supplier_id": "s-1", "name": "UD Amplang", "products": []}]}
        raise ToolError(f"path tidak dikenal {path}")

    async def post(self, path, body):
        self.posts.append((path, body))
        if path == "/purchase-orders":
            total = sum(i["qty"] for i in body["items"]) * 18000
            return {"po_id": f"po-{len(self.posts)}", "status": "draft", "total": total}
        if path == "/production-plans":
            total = body.get("max_total", 30)
            return {"plan_id": f"plan-{len(self.posts)}", "status": "draft", "target_text": "Senin", "total": total}
        if path == "/production-plans/submit":
            self.pa += 1
            return {
                "pending_action_id": f"pa-{self.pa}",
                "status": "pending",
                "action_type": "approve_production_plan",
                "payload": {"plan_id": body["plan_id"]},
            }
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


@pytest.fixture
def legacy(monkeypatch):
    monkeypatch.setattr(settings, "legacy_features", True)


def test_full_flow_reject_then_approve(legacy):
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


def test_core_tools_hide_legacy():
    assert set(active_tools()) == set(CORE)
    assert "create_draft_po" not in active_tools()


def test_hidden_tool_cannot_be_called():
    """Menyembunyikan tool saja tidak cukup: panggilannya juga harus ditolak."""

    async def scenario():
        agent, store, llm, api = make([PLAN, call("create_draft_po", {"supplier_id": "s", "items": []}), say("ok")])
        await agent.start(CTX)
        await settle(agent)
        assert api.posts == []

    asyncio.run(scenario())


def test_production_plan_reject_revise_approve():
    tuna = {"product_id": "p-tuna", "action": "set", "qty": 15, "reason": "ikan tinggal sedikit"}
    script = [
        PLAN,
        call("get_production_context"),
        # tanggal salah format ditolak sebelum sampai ke server
        call("create_draft_plan", {"target_date": "besok"}),
        call("create_draft_plan", {"target_date": "2027-01-04", "constraints": None}),
        call("request_production_plan", {"plan_id": "plan-1", "reason": "Rata-rata 30 buah per hari"}),
        call("create_draft_plan", {"target_date": "2027-01-04", "constraints": [tuna]}),
        call("request_production_plan", {"plan_id": "plan-3", "reason": "Tuna dikurangi menjadi 15"}),
        say("- Rencana: disetujui."),
    ]

    async def scenario():
        agent, store, llm, api = make(script)
        rid = await agent.start({**CTX, "instruction": "Besok buat berapa?"})
        await settle(agent)
        assert store.runs[rid]["status"] == "awaiting_approval"
        await agent.resume(rid, "pa-1", "rejected", "Tuna cukup 15", None)
        await settle(agent)
        await agent.resume(rid, "pa-2", "approved", None, {"total": 25})
        await settle(agent)
        assert store.runs[rid]["status"] == "completed"
        drafts = [b for p, b in api.posts if p == "/production-plans"]
        assert drafts == [{"target_date": "2027-01-04"}, {"target_date": "2027-01-04", "constraints": [tuna]}]
        arts = store.steps[-1]["output"]["artifacts"]
        assert [a["id"] for a in arts if a["type"] == "plan"] == ["plan-1", "plan-3"]

    asyncio.run(scenario())


def test_simulation_flow_is_labelled_and_uses_real_gate():
    async def scenario():
        store, api = MemStore(), FakeApi()
        agent = Agent(store, llm_factory=SimulatedLLM, api_factory=lambda b, r: api)
        rid = await agent.start({**CTX, "instruction": "Siapkan produksi besok, jangan buat bukhari"})
        await settle(agent)
        assert store.runs[rid]["status"] == "awaiting_approval"
        assert api.posts[0][1]["constraints"][0]["product_id"] == "p-bukhari"
        await agent.resume(rid, "pa-1", "rejected", "maksimal 20", None)
        await settle(agent)
        again = [b for p, b in api.posts if p == "/production-plans"][1]
        assert again["max_total"] == 20 and again["constraints"][0]["product_id"] == "p-bukhari"
        await agent.resume(rid, "pa-2", "approved", None, {"total": 20})
        await settle(agent)
        assert store.runs[rid]["status"] == "completed"
        assert store.runs[rid]["summary"].startswith("[Simulasi")

    asyncio.run(scenario())


def test_simulation_rules():
    products = [{"product_id": "b", "name": "Arem Bukhari"}, {"product_id": "t", "name": "Arem Tuna Pedas"}]
    assert parse_rules("modal maksimal Rp300 ribu", products) == {"max_cost": 300_000}
    assert parse_rules("maksimal 120 buah", products) == {"max_total": 120}
    assert parse_rules("siapkan produksi besok", products) == {}
    assert parse_rules("susun tanpa sisa kemarin", products) == {"use_leftover": False}
    cakes = [{**p, "category": "Arem-arem"} for p in products] + [
        {"product_id": "k", "name": "Lemper Ayam", "category": "Kue"}
    ]
    assert [c["product_id"] for c in parse_rules("jangan buat kue", cakes)["constraints"]] == ["k"]
    assert [c["product_id"] for c in parse_rules("jangan buat arem bukhari", cakes)["constraints"]] == ["b"]


def test_simulation_does_not_answer_reports_with_a_plan():
    assert intent("Siapkan rencana produksi untuk hari produksi berikutnya.") == "plan"
    assert intent("Modal untuk besok maksimal Rp400.000. Berapa yang sebaiknya dibuat?") == "plan"
    assert intent("Berapa omzet minggu ini?") == "sales"

    async def scenario():
        store, api = MemStore(), FakeApi()
        agent = Agent(store, llm_factory=SimulatedLLM, api_factory=lambda b, r: api)
        rid = await agent.start({**CTX, "instruction": "Buatkan laporan penjualan mingguan."})
        await settle(agent)
        assert [p for p, _ in api.posts] == ["/reports"]
        assert store.runs[rid]["status"] == "completed"
        # Kalimat yang disarankan kartu persetujuan saat ada pesanan baru harus dimengerti
        rid = await agent.start({**CTX, "instruction": "Siapkan produksi besok"})
        await settle(agent)
        await agent.resume(rid, "pa-1", "rejected", "susun ulang, ada pesanan baru", None)
        await settle(agent)
        assert store.runs[rid]["status"] == "awaiting_approval"

    asyncio.run(scenario())
