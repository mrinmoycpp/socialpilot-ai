"""Internal API routes for starting, inspecting, and resuming LangGraph workflows."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from langgraph.types import Command

from app.core.security import require_internal_api_key
from app.schemas.workflow import (
    WorkflowResumeRequest,
    WorkflowStartRequest,
    WorkflowStateResponse,
)

router = APIRouter(
    prefix="/internal/v1/workflows",
    tags=["Workflows"],
    dependencies=[Depends(require_internal_api_key)],
)


def _snapshot_to_response(thread_id: str, snapshot: Any) -> WorkflowStateResponse:
    values: dict[str, Any] = snapshot.values or {}
    waiting = bool(snapshot.next and "human_approval" in snapshot.next)
    return WorkflowStateResponse(
        thread_id=thread_id,
        status="WAITING_APPROVAL" if waiting else values.get("status", "UNKNOWN"),
        current_node=values.get("current_node"),
        revision_count=int(values.get("revision_count", 0)),
        review_score=values.get("review_score"),
        research_notes=values.get("research_notes"),
        strategy_brief=values.get("strategy_brief"),
        generated_content=values.get("generated_content"),
        publish_status=values.get("publish_status"),
        waiting_for_human=waiting,
        history=list(values.get("history", [])),
    )


@router.post("/start", response_model=WorkflowStateResponse, status_code=status.HTTP_201_CREATED)
def start_workflow(payload: WorkflowStartRequest, request: Request) -> WorkflowStateResponse:
    thread_id = payload.thread_id or f"wf-{uuid.uuid4().hex}"
    config = {"configurable": {"thread_id": thread_id}}
    workflow = request.app.state.workflow

    initial_state = {
        "topic": payload.topic,
        "brand_name": payload.brand_name,
        "target_audience": payload.target_audience,
        "platform": payload.platform.value,
        "tone": payload.tone,
        "objective": payload.objective,
        "keywords": payload.keywords,
        "revision_count": 0,
        "max_revisions": payload.max_revisions,
        "history": [],
    }

    workflow.invoke(initial_state, config=config)
    snapshot = workflow.get_state(config)
    return _snapshot_to_response(thread_id, snapshot)


@router.get("/{thread_id}", response_model=WorkflowStateResponse)
def get_workflow_state(thread_id: str, request: Request) -> WorkflowStateResponse:
    workflow = request.app.state.workflow
    config = {"configurable": {"thread_id": thread_id}}
    snapshot = workflow.get_state(config)
    if not snapshot.values:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workflow not found.")
    return _snapshot_to_response(thread_id, snapshot)


@router.post("/{thread_id}/resume", response_model=WorkflowStateResponse)
def resume_workflow(
    thread_id: str,
    payload: WorkflowResumeRequest,
    request: Request,
) -> WorkflowStateResponse:
    workflow = request.app.state.workflow
    config = {"configurable": {"thread_id": thread_id}}
    snapshot = workflow.get_state(config)
    if not snapshot.values:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workflow not found.")
    if not (snapshot.next and "human_approval" in snapshot.next):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Workflow is not currently waiting for human approval.",
        )

    workflow.invoke(
        Command(resume={"decision": payload.decision, "feedback": payload.feedback}),
        config=config,
    )
    updated_snapshot = workflow.get_state(config)
    return _snapshot_to_response(thread_id, updated_snapshot)
