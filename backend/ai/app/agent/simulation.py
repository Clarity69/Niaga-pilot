"""Mode simulasi: pengganti LLM untuk mencoba alur tanpa API key.

Ini BUKAN AI. Langkahnya tetap dan hanya mengenali pola kalimat sederhana ("maksimal 150", "modal 300 ribu",
"jangan buat bukhari"). Setiap pesannya diawali "[Simulasi]". Tool, perhitungan, dan gerbang persetujuan
yang dipakai sama persis dengan mode Gemini.
"""

import json
import re
from typing import Any

from .llm import Content, LLMResult, parse_content

TAG = "[Simulasi, tanpa AI]"
STEPS = [
    ("Membaca penjualan, pesanan, dan sisa", "get_production_context"),
    ("Menyusun draf rencana produksi", "create_draft_plan"),
    ("Mengajukan rencana ke pemilik", "request_production_plan"),
]
GENERIC = {"arem", "kue", "ayam", "sapi", "gurih", "pedas"}


def _say(text: str) -> LLMResult:
    return parse_content({"role": "model", "parts": [{"text": text}]})


def _call(name: str, args: dict[str, Any], text: str) -> LLMResult:
    return parse_content(
        {"role": "model", "parts": [{"text": f"{TAG} {text}"}, {"functionCall": {"name": name, "args": args}}]}
    )


def parse_rules(text: str, products: list[dict[str, Any]]) -> dict[str, Any]:
    t = text.lower()
    out: dict[str, Any] = {}
    if m := re.search(r"(?:modal|budget|anggaran)\D{0,25}([\d.]+)\s*(ribu|rb|k|juta|jt)?\b", t):
        unit = {"ribu": 1e3, "rb": 1e3, "k": 1e3, "juta": 1e6, "jt": 1e6}.get(m[2] or "", 1)
        if (cost := float(m[1].replace(".", "") or 0) * unit) > 0:
            out["max_cost"] = cost
    elif m := re.search(r"(?:maksimal|maks|paling banyak|total)\D{0,15}(\d+)", t):
        if int(m[1]) > 0:
            out["max_total"] = int(m[1])
    rules = []
    for m in re.finditer(r"(?:jangan|tanpa|tidak usah|stop)\s+(?:buat\s+|bikin\s+)?([a-z ]+)", t):
        words = {w for w in m[1].split() if len(w) >= 3} - GENERIC
        rules += [
            {"product_id": p["product_id"], "action": "exclude", "reason": "permintaan pemilik"}
            for p in products
            if words & set(p["name"].lower().split())
        ]
    if rules:
        out["constraints"] = list({r["product_id"]: r for r in rules}.values())
    return out


class SimulatedLLM:
    async def generate(self, system, contents: list[Content], tools=None, mode="AUTO", json_schema=None) -> LLMResult:
        if json_schema:
            return _say(json.dumps({"steps": [{"step": i, "goal": g, "tool": t} for i, (g, t) in enumerate(STEPS, 1)]}))
        instruction = re.search(r'Instruksi pemilik: "(.*?)"\n', contents[0]["parts"][0]["text"], re.S)
        text = instruction[1] if instruction else ""
        results = [p["functionResponse"] for c in contents for p in c["parts"] if "functionResponse" in p]
        if not results:
            return _call("get_production_context", {}, "Membaca data produksi untuk hari produksi berikutnya.")
        last, body = results[-1]["name"], results[-1]["response"]
        if "error" in body:
            return _say(f"{TAG} Berhenti karena: {body['error']}")
        context = next(r["response"]["result"] for r in results if r["name"] == "get_production_context")
        if last == "get_production_context":
            return self._draft(context, text, "Menyusun draf dari hitungan server.")
        if last == "create_draft_plan":
            plan = body["result"]
            reason = (
                f"Total {plan['total']} buah untuk {plan['target_text']} dari rata-rata penjualan, pesanan, dan sisa."
            )
            return _call("request_production_plan", {"plan_id": plan["plan_id"], "reason": reason}, reason)
        if body.get("status") == "approved_and_executed":
            total = (body.get("result") or {}).get("total", "-")
            return _say(
                f"{TAG}\n- Rencana: disetujui pemilik, total {total} buah.\n- Lihat rinciannya di menu Produksi."
            )
        if body.get("status") == "rejected":
            note = body.get("owner_note", "")
            if parse_rules(note, context["products"]):
                return self._draft(context, f"{note}. {text}", "Menyusun ulang sesuai alasan penolakan.")
            return _say(
                f"{TAG}\n- Rencana ditolak. Mode ini hanya mengenali alasan seperti 'maksimal 120', "
                "'modal 300 ribu', atau 'jangan buat bukhari'. Isi rencana sendiri di menu Produksi bila perlu."
            )
        return _say(f"{TAG} Persetujuan gagal dijalankan: {body.get('owner_note', '-')}")

    @staticmethod
    def _draft(context: dict[str, Any], text: str, say: str) -> LLMResult:
        args = {"target_date": context["target_date"], **parse_rules(text, context["products"])}
        return _call("create_draft_plan", args, say)
