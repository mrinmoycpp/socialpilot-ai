"""Pydantic schemas for LangGraph workflow execution & human-in-the-loop resume."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.content import GenerateContentRequest


class WorkflowStartRequest(GenerateContentRequest):
    thread_id: str | None = Field(default=None, min_length=4, max_length=128)
    max_revisions: int = Field(default=2, ge=0, le=5)


class WorkflowResumeRequest(BaseModel):
    decision: Literal["approved", "rejected", "regenerate"]
    feedback: str | None = Field(default=None, max_length=1000)


class WorkflowStateResponse(BaseModel):
    thread_id: str
    status: str
    current_node: str | None = None
    revision_count: int = 0
    review_score: float | None = None
    research_notes: str | None = None
    strategy_brief: str | None = None
    generated_content: dict[str, Any] | None = None
    publish_status: str | None = None
    waiting_for_human: bool = False
    history: list[str] = Field(default_factory=list)
