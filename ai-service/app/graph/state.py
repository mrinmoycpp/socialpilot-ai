"""Typed LangGraph state definition shared across all workflow nodes."""

from __future__ import annotations

from typing import Any, Literal, TypedDict

HumanDecision = Literal["approved", "rejected", "regenerate"]


class AgentState(TypedDict, total=False):
    """State persisted at every LangGraph step and checkpoint."""

    # Input brief
    topic: str
    brand_name: str
    target_audience: str
    platform: str
    tone: str
    objective: str
    keywords: list[str]

    # Intermediate agent outputs
    research_notes: str
    strategy_brief: str
    generated_content: dict[str, Any]

    # Review & self-correction loop
    review_score: float
    review_feedback: str
    revision_count: int
    max_revisions: int

    # Human-in-the-loop approval
    human_decision: HumanDecision | None
    human_feedback: str | None

    # Downstream scheduling & publishing handoff
    schedule_ready: bool
    scheduled_for: str | None
    publish_status: str

    # Observability trace
    status: str
    current_node: str
    history: list[str]
