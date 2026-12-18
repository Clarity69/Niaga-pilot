"""Konversi skema pydantic → subset OpenAPI yang diterima function declaration Gemini."""

from typing import Any

from pydantic import BaseModel

_KEEP = {"type", "properties", "required", "enum", "items", "description", "minimum", "maximum", "minItems", "maxItems"}


def _clean(node: Any, defs: dict[str, Any]) -> Any:
    if isinstance(node, list):
        return [_clean(n, defs) for n in node]
    if not isinstance(node, dict):
        return node
    if "$ref" in node:
        return _clean(defs[node["$ref"].split("/")[-1]], defs)
    if "anyOf" in node:  # Optional[X] → X + nullable
        options = [o for o in node["anyOf"] if o.get("type") != "null"]
        merged = {**_clean(options[0], defs), "nullable": True} if len(options) == 1 else _clean(options[0], defs)
        if "description" in node:
            merged["description"] = node["description"]
        return merged
    out: dict[str, Any] = {}
    for k, v in node.items():
        if k == "properties":
            out[k] = {name: _clean(sub, defs) for name, sub in v.items()}
        elif k == "const":
            out["enum"] = [v]
        elif k in _KEEP:
            out[k] = _clean(v, defs)
    if "default" in node and node["default"] is not None and "description" in out:
        out["description"] += f" (bawaan: {node['default']})"
    return out


def to_gemini_schema(model: type[BaseModel]) -> dict[str, Any]:
    raw = model.model_json_schema()
    schema = _clean(raw, raw.get("$defs", {}))
    schema.setdefault("type", "object")
    schema.setdefault("properties", {})
    return schema
