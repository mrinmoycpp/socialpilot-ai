"""Tests for the LangGraph multi-agent workflow, conditional routing, and interrupts."""

from __future__ import annotations

from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import MemorySaver

from app.core.config import Settings
from app.graph.workflow import build_workflow
from app.main import create_app
from app.schemas.content import GenerateContentRequest, GeneratedContentResponse

API_KEY = "test-workflow-secret"
HEADERS = {"X-Internal-API-Key": API_KEY}


def _brief(platform: str = "LINKEDIN") -> dict:
    return {
        "topic": "Automating SaaS content pipelines",
        "brand_name": "SocialPilot AI",
        "target_audience": "Indie hackers and founders",
        "platform": platform,
        "tone": "Clear and energetic",
        "objective": "Awareness",
        "keywords": ["AI", "LangGraph"],
    }


def test_workflow_start_interrupt_reject_regenerate_then_approve() -> None:
    settings = Settings(app_env="test", internal_api_key=API_KEY, llm_provider="mock")
    client = TestClient(create_app(settings))

    # 1. Start workflow -> runs research, strategy, generate, review, pauses at human_approval
    started = client.post("/internal/v1/workflows/start", headers=HEADERS, json=_brief("X"))
    assert started.status_code == 201
    state = started.json()
    thread_id = state["thread_id"]
    assert state["status"] == "WAITING_APPROVAL"
    assert state["waiting_for_human"] is True
    assert state["review_score"] == 1.0
    assert state["history"] == ["research", "strategy", "generate", "review"]
    assert len(state["generated_content"]["caption"]) <= 280

    # 2. Request regeneration with feedback -> loops back to generate -> review -> pauses again
    regen = client.post(
        f"/internal/v1/workflows/{thread_id}/resume",
        headers=HEADERS,
        json={"decision": "regenerate", "feedback": "Make it punchier"},
    )
    assert regen.status_code == 200
    r_state = regen.json()
    assert r_state["status"] == "WAITING_APPROVAL"
    assert r_state["waiting_for_human"] is True
    assert r_state["revision_count"] >= 1
    assert "[Revised]" in r_state["generated_content"]["caption"]

    # 3. Approve -> runs schedule and publish nodes -> COMPLETED
    approved = client.post(
        f"/internal/v1/workflows/{thread_id}/resume",
        headers=HEADERS,
        json={"decision": "approved"},
    )
    assert approved.status_code == 200
    done = approved.json()
    assert done["status"] == "COMPLETED"
    assert done["waiting_for_human"] is False
    assert done["publish_status"] == "READY_FOR_BULLMQ_DISPATCH"
    assert done["history"][-2:] == ["schedule", "publish"]

    # 4. Resuming a completed workflow returns 409 Conflict
    again = client.post(
        f"/internal/v1/workflows/{thread_id}/resume",
        headers=HEADERS,
        json={"decision": "approved"},
    )
    assert again.status_code == 409


def test_auto_review_loop_stops_at_max_revisions() -> None:
    calls = {"count": 0}

    class _WeakDraftProvider:
        name = "weak-test"

        def generate(self, request: GenerateContentRequest) -> GeneratedContentResponse:
            calls["count"] += 1
            return GeneratedContentResponse(
                platform=request.platform,
                caption="x" * 300,  # exceeds X 280 limit -> triggers review failure
                hashtags=[],
                call_to_action="CTA",
                provider=self.name,
                is_mock=True,
            )

    graph = build_workflow(MemorySaver(), lambda: _WeakDraftProvider())
    config = {"configurable": {"thread_id": "test-loop"}}
    graph.invoke(
        {
            **_brief("X"),
            "revision_count": 0,
            "max_revisions": 2,
            "history": [],
        },
        config=config,
    )
    snapshot = graph.get_state(config)
    # After max_revisions=2, graph MUST exit the loop and wait for human approval
    assert "human_approval" in snapshot.next
    assert snapshot.values["review_score"] < 0.75
    assert calls["count"] >= 2
