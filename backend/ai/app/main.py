"""Entry point FastAPI. Endpoint model (/ml) di F6; endpoint agent (/agent) di F7."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from .ml.model import load_artifact
from .ml.router import router as ml_router


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    load_artifact()  # muat model saat start agar permintaan pertama tidak lambat
    yield


app = FastAPI(title="NiagaPilot AI Service", version="0.1.0", lifespan=lifespan)
app.include_router(ml_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "ai"}
