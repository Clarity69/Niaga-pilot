"""Endpoint agent (internal, dipanggil Express dengan X-Internal-Token)."""

from functools import lru_cache
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..security import require_internal_token
from .loop import Agent, ResumeError
from .store import SupabaseRunStore

router = APIRouter(prefix="/agent", tags=["agent"], dependencies=[Depends(require_internal_token)])


@lru_cache(maxsize=1)
def get_agent() -> Agent:
    try:
        return Agent(SupabaseRunStore())
    except RuntimeError as e:
        raise HTTPException(503, str(e)) from e


AgentDep = Annotated[Agent, Depends(get_agent)]


class StartRun(BaseModel):
    business_id: str
    user_id: str
    user_name: str
    business_name: str
    business_city: str
    instruction: str = Field(min_length=5, max_length=500)


class Resume(BaseModel):
    run_id: str
    pending_action_id: str
    decision: Literal["approved", "rejected", "failed"]
    note: str | None = Field(None, max_length=1000)
    result: dict[str, Any] | None = None


@router.post("/runs", status_code=202)
async def start_run(body: StartRun, agent: AgentDep) -> dict[str, str]:
    run_id = await agent.start(body.model_dump())
    return {"run_id": run_id}


@router.post("/resume", status_code=202)
async def resume(body: Resume, agent: AgentDep) -> dict[str, str]:
    try:
        status = await agent.resume(body.run_id, body.pending_action_id, body.decision, body.note, body.result)
    except ResumeError as e:
        raise HTTPException(e.status, str(e)) from e
    return {"status": status}
