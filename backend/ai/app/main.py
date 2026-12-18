"""Entry point FastAPI. Endpoint agent (/agent/*) dan model (/ml/*) ditambahkan pada F6–F7."""

from fastapi import FastAPI

app = FastAPI(title="NiagaPilot AI Service", version="0.1.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "ai"}
