"""Agent loop: PLAN → EXECUTE → ADAPT → GATE → RESUME → FINAL (AGENT.md §5.1).

Setiap langkah dicatat ke agent_steps (tampil real-time di UI). Transkrip LLM dan panggilan
kritis yang menunggu keputusan disimpan di agent_runs.state, sehingga run bisa dilanjutkan setelah
pemilik menyetujui/menolak — bahkan setelah AI service di-restart.
"""

import asyncio
import json
import logging
import time
from collections.abc import Callable
from typing import Any

from pydantic import ValidationError

from .internal_api import HttpInternalApi, InternalApi, ToolError
from .llm import Content, LLMClient, LLMError, default_llm
from .prompts import EXECUTE_PROMPT, PLAN_SCHEMA, planning_prompt, system_prompt
from .store import RunStore
from .tools import UpdatePlanArgs, active_tools, declarations

log = logging.getLogger(__name__)

MAX_TOOL_CALLS = 10
MAX_PLAN_UPDATES = 3
TOOL_TIMEOUT_S = 20
RUN_BUDGET_MS = 120_000


ARTIFACT_KEYS = (("plan_id", "plan"), ("po_id", "po"), ("promo_id", "promo"), ("report_id", "report"))


class AgentFailure(Exception):
    """Kegagalan run dengan pesan yang aman ditampilkan ke pengguna."""


class ResumeError(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status


def _fr(name: str, response: dict[str, Any], call_id: str | None) -> dict[str, Any]:
    part: dict[str, Any] = {"functionResponse": {"name": name, "response": response}}
    if call_id:
        part["functionResponse"]["id"] = call_id
    return part


def _drop_nulls(v):
    """Gemini kadang mengisi field opsional/asing dengan null; null diperlakukan sebagai tidak diisi."""
    if isinstance(v, dict):
        return {k: _drop_nulls(x) for k, x in v.items() if x is not None}
    if isinstance(v, list):
        return [_drop_nulls(x) for x in v]
    return v


def _fmt_errors(e: ValidationError) -> str:
    return "; ".join(f"{'.'.join(str(x) for x in err['loc']) or 'argumen'}: {err['msg']}" for err in e.errors()[:5])


class Agent:
    def __init__(
        self,
        store: RunStore,
        llm_factory: Callable[[], LLMClient] = default_llm,
        api_factory: Callable[[str, str], InternalApi] = HttpInternalApi,
    ) -> None:
        self.store = store
        self.llm_factory = llm_factory
        self.api_factory = api_factory
        self.tasks: set[asyncio.Task[None]] = set()
        self.locks: dict[str, asyncio.Lock] = {}
        # State terbaru per run yang sedang berjalan (lebih baru daripada yang tersimpan di DB).
        self.live: dict[str, dict[str, Any]] = {}

    # ------------------------------------------------------------ API publik

    async def start(self, ctx: dict[str, str]) -> str:
        run_id = await self.store.create_run(ctx["business_id"], ctx["user_id"], ctx["instruction"])
        self._spawn(run_id, self._begin(run_id, ctx))
        return run_id

    async def resume(
        self, run_id: str, pending_action_id: str, decision: str, note: str | None, result: dict[str, Any] | None
    ) -> str:
        """Dipanggil Express setelah owner memutuskan. decision: approved | rejected | failed."""
        lock = self.locks.setdefault(run_id, asyncio.Lock())
        async with lock:
            run = await self.store.get_run(run_id)
            if not run:
                raise ResumeError(404, "Agent run tidak ditemukan.")
            state = run.get("state") or {}
            gate = state.get("gate")
            if run["status"] != "awaiting_approval" or not gate or pending_action_id not in gate["slots"]:
                raise ResumeError(409, "Run ini tidak sedang menunggu keputusan untuk aksi tersebut.")
            if pending_action_id in gate["decisions"]:
                raise ResumeError(409, "Keputusan untuk aksi ini sudah diterima.")

            gate["decisions"][pending_action_id] = {"decision": decision, "note": note, "result": result}
            msg = {
                "approved": "Pemilik menyetujui aksi; aksi telah dieksekusi.",
                "rejected": f"Pemilik menolak aksi. Alasan: {note or '-'}",
                "failed": f"Aksi disetujui tetapi gagal dieksekusi: {note or '-'}",
            }[decision]
            await self._step(
                run,
                state,
                "reasoning",
                output={"message": msg, "pending_action_id": pending_action_id},
                status=decision,
            )

            if len(gate["decisions"]) < len(gate["slots"]):
                await self.store.update_run(run_id, state=state)
                return "waiting"  # masih ada aksi lain di gerbang yang sama

            responses = list(gate["responses"])
            for pa_id, idx in gate["slots"].items():
                d = gate["decisions"][pa_id]
                status = {"approved": "approved_and_executed", "rejected": "rejected", "failed": "approval_failed"}[
                    d["decision"]
                ]
                body: dict[str, Any] = {"status": status, "pending_action_id": pa_id}
                if d["note"]:
                    body["owner_note"] = d["note"]
                if d["result"]:
                    body["result"] = d["result"]
                if d["decision"] == "rejected":
                    body["instruction"] = "Susun ulang rencana sesuai alasan pemilik, lalu ajukan lagi bila perlu."
                responses[idx] = _fr(responses[idx]["name"], body, responses[idx].get("id"))
            state["contents"].append({"role": "user", "parts": responses})
            state["gate"] = None
            await self.store.update_run(run_id, status="running", state=state)
            run["status"] = "running"
            self._spawn(run_id, self._loop(run, state))
            return "resumed"

    # ------------------------------------------------------------ internal

    def _spawn(self, run_id: str, coro: Any) -> None:
        task = asyncio.create_task(self._guard(run_id, coro))
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)
        task.add_done_callback(lambda _t: self.live.pop(run_id, None))

    async def _guard(self, run_id: str, coro: Any) -> None:
        try:
            await coro
            return
        except (AgentFailure, LLMError) as e:
            await self._fail(run_id, str(e))
        except Exception:
            log.exception("Agent run %s gagal", run_id)
            await self._fail(run_id, "Terjadi kesalahan internal pada agent. Coba jalankan ulang instruksi.")

    async def _fail(self, run_id: str, message: str) -> None:
        try:
            run = await self.store.get_run(run_id)
            if run:
                state = self.live.get(run_id) or run.get("state") or {"next_idx": 0}
                await self._step(run, state, "final", output={"error": message}, status="error")
                await self.store.update_run(run_id, status="failed", error=message, state=state)
        except Exception:
            log.exception("Gagal menandai run %s sebagai failed", run_id)
        finally:
            self.live.pop(run_id, None)

    async def _step(self, run: dict[str, Any], state: dict[str, Any], type_: str, **fields: Any) -> None:
        idx = state.get("next_idx", 0)
        state["next_idx"] = idx + 1
        self.live[run["id"]] = state
        await self.store.add_step(run, idx, type_, **fields)

    def _check_budget(self, state: dict[str, Any], seg_start: float) -> None:
        if state["elapsed_ms"] + (time.monotonic() - seg_start) * 1000 > RUN_BUDGET_MS:
            raise AgentFailure("Agent melebihi batas waktu 2 menit. Coba instruksi yang lebih spesifik.")

    async def _begin(self, run_id: str, ctx: dict[str, str]) -> None:
        run = await self.store.get_run(run_id)
        assert run is not None
        state: dict[str, Any] = {
            "ctx": {k: ctx[k] for k in ("business_name", "business_city", "user_name")},
            "contents": [],
            "next_idx": 0,
            "tool_calls": 0,
            "plan_updates": 0,
            "elapsed_ms": 0,
            "artifacts": [],
            "gate": None,
        }
        seg_start = time.monotonic()
        llm = self.llm_factory()
        system = system_prompt(state["ctx"])

        # PLAN
        t0 = time.monotonic()
        user_plan: Content = {"role": "user", "parts": [{"text": planning_prompt(ctx["instruction"])}]}
        res = await llm.generate(system, [user_plan], json_schema=PLAN_SCHEMA)
        try:
            steps = json.loads(res.text)["steps"]
            assert isinstance(steps, list) and steps
        except (ValueError, KeyError, AssertionError, TypeError):
            steps = [{"step": 1, "goal": ctx["instruction"], "tool": None}]
        plan = [{"step": i + 1, "goal": str(s.get("goal", "")), "tool": s.get("tool")} for i, s in enumerate(steps)]
        await self._step(
            run, state, "plan", output={"steps": plan}, status="ok", duration_ms=int((time.monotonic() - t0) * 1000)
        )
        state["contents"] = [
            user_plan,
            {"role": "model", "parts": [{"text": json.dumps({"steps": plan}, ensure_ascii=False)}]},
            {"role": "user", "parts": [{"text": EXECUTE_PROMPT}]},
        ]
        state["elapsed_ms"] += int((time.monotonic() - seg_start) * 1000)
        await self.store.update_run(run_id, status="running", plan=plan, state=state)
        await self._loop(run, state)

    async def _loop(self, run: dict[str, Any], state: dict[str, Any]) -> None:
        seg_start = time.monotonic()
        llm = self.llm_factory()
        system = system_prompt(state["ctx"])
        tools = declarations()
        api = self.api_factory(run["business_id"], run["id"])

        while True:
            self._check_budget(state, seg_start)
            mode = "NONE" if state["tool_calls"] >= MAX_TOOL_CALLS else "AUTO"
            res = await llm.generate(system, state["contents"], tools=tools, mode=mode)
            state["contents"].append(res.content)

            if not res.calls:  # FINAL
                summary = res.text or "Agent selesai, tetapi tidak menghasilkan ringkasan."
                await self._step(
                    run, state, "final", output={"summary": summary, "artifacts": state["artifacts"]}, status="ok"
                )
                state["elapsed_ms"] += int((time.monotonic() - seg_start) * 1000)
                await self.store.update_run(run["id"], status="completed", summary=summary, state=state)
                return

            if res.text:  # penjelasan yang menyertai panggilan tool
                await self._step(run, state, "reasoning", output={"message": res.text}, status="ok")

            responses: list[dict[str, Any]] = []
            slots: dict[str, int] = {}
            for call in res.calls:
                self._check_budget(state, seg_start)
                if call.name == "update_plan":
                    responses.append(await self._update_plan(run, state, call.args, call.id))
                    continue
                tool = active_tools().get(call.name)
                if tool is None:
                    responses.append(_fr(call.name, {"error": f"Tool '{call.name}' tidak tersedia."}, call.id))
                    continue
                if state["tool_calls"] >= MAX_TOOL_CALLS:
                    responses.append(
                        _fr(
                            call.name,
                            {
                                "error": "Batas 10 panggilan tool tercapai. Berikan jawaban "
                                "akhir dari data yang sudah ada."
                            },
                            call.id,
                        )
                    )
                    continue
                state["tool_calls"] += 1
                await self._step(run, state, "tool_call", tool_name=tool.name, input=call.args, status="running")
                t0 = time.monotonic()
                try:
                    args = tool.args.model_validate(_drop_nulls(call.args))
                    output = await asyncio.wait_for(tool.handler(api, args), TOOL_TIMEOUT_S)
                    ok = True
                except ValidationError as e:
                    output, ok = {"error": f"Argumen tidak valid: {_fmt_errors(e)}"}, False
                except TimeoutError:
                    output, ok = {"error": f"Tool melebihi batas waktu {TOOL_TIMEOUT_S} detik."}, False
                except ToolError as e:
                    output, ok = {"error": str(e)}, False
                duration = int((time.monotonic() - t0) * 1000)
                await self._step(
                    run,
                    state,
                    "tool_result",
                    tool_name=tool.name,
                    output=output,
                    status="ok" if ok else "error",
                    duration_ms=duration,
                )

                if ok and tool.kind == "write_safe":
                    for key, kind in ARTIFACT_KEYS:
                        if key in output:
                            state["artifacts"].append({"type": kind, "id": output[key], "status": "draft"})
                if ok and tool.kind == "critical":  # GATE: tunggu keputusan owner
                    pa_id = output["pending_action_id"]
                    state["artifacts"].append(
                        {"type": "pending_action", "id": pa_id, "action_type": output["action_type"]}
                    )
                    await self._step(
                        run,
                        state,
                        "approval_request",
                        tool_name=tool.name,
                        status="pending",
                        output={
                            "pending_action_id": pa_id,
                            "action_type": output["action_type"],
                            "payload": output["payload"],
                            "reason": call.args.get("reason"),
                        },
                    )
                    slots[pa_id] = len(responses)
                    responses.append({"name": call.name, "id": call.id})  # diisi saat resume
                    continue
                responses.append(_fr(call.name, {"result": output} if ok else output, call.id))

            if slots:
                state["gate"] = {"responses": responses, "slots": slots, "decisions": {}}
                state["elapsed_ms"] += int((time.monotonic() - seg_start) * 1000)
                fields: dict[str, Any] = {"status": "awaiting_approval", "state": state}
                if res.text:
                    fields["summary"] = res.text  # ringkasan sementara sambil menunggu persetujuan
                await self.store.update_run(run["id"], **fields)
                return

            state["contents"].append({"role": "user", "parts": responses})
            await self.store.update_run(run["id"], state=state)

    async def _update_plan(
        self, run: dict[str, Any], state: dict[str, Any], raw: dict[str, Any], call_id: str | None
    ) -> dict[str, Any]:
        if state["plan_updates"] >= MAX_PLAN_UPDATES:
            return _fr("update_plan", {"error": "Rencana sudah terlalu sering diubah; lanjutkan eksekusi."}, call_id)
        try:
            args = UpdatePlanArgs.model_validate(_drop_nulls(raw))
        except ValidationError as e:
            return _fr("update_plan", {"error": f"Argumen tidak valid: {_fmt_errors(e)}"}, call_id)
        state["plan_updates"] += 1
        plan = [{"step": i + 1, "goal": g, "tool": None} for i, g in enumerate(args.steps)]
        await self._step(
            run,
            state,
            "reasoning",
            status="ok",
            output={"message": "Rencana diperbarui", "reason": args.reason, "steps": plan},
        )
        await self.store.update_run(run["id"], plan=plan)
        return _fr("update_plan", {"result": "Rencana diperbarui. Lanjutkan."}, call_id)
