"""Logical agent nodes for the SocialPilot AI LangGraph workflow."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from langgraph.types import interrupt

from app.graph.state import AgentState
from app.llm.base import LLMProvider
from app.schemas.content import PLATFORM_MAX_CHARS, GenerateContentRequest, Platform


def _append_history(state: AgentState, entry: str) -> list[str]:
    return [*state.get("history", []), entry]


def make_nodes(provider_factory: Callable[[], LLMProvider]) -> dict[str, Any]:
    """Create workflow node callables wired to the given LLM provider factory."""

    def research_node(state: AgentState) -> AgentState:
        keywords = ", ".join(state.get("keywords", [])) or "core industry themes"
        notes = (
            f"Audience focus: {state['target_audience']}. "
            f"Key angles around '{state['topic']}' emphasizing {keywords}."
        )
        return {
            "research_notes": notes,
            "current_node": "research",
            "status": "RUNNING",
            "history": _append_history(state, "research"),
        }

    def strategy_node(state: AgentState) -> AgentState:
        platform = Platform(state["platform"])
        max_chars = PLATFORM_MAX_CHARS[platform]
        brief = (
            f"Platform: {platform.value} (limit {max_chars} chars). "
            f"Tone: {state['tone']}. Objective: {state['objective']}. "
            "Lead with a clear hook, deliver one practical insight, and end with a CTA."
        )
        return {
            "strategy_brief": brief,
            "current_node": "strategy",
            "status": "RUNNING",
            "history": _append_history(state, "strategy"),
        }

    def generate_node(state: AgentState) -> AgentState:
        feedback = state.get("human_feedback") or state.get("review_feedback") or None
        request = GenerateContentRequest(
            topic=state["topic"],
            brand_name=state["brand_name"],
            target_audience=state["target_audience"],
            platform=Platform(state["platform"]),
            tone=state["tone"],
            objective=state["objective"],
            keywords=state.get("keywords", []),
            feedback=feedback,
        )
        provider = provider_factory()
        generated = provider.generate(request)
        revision_count = int(state.get("revision_count", 0))
        if feedback:
            revision_count += 1

        return {
            "generated_content": generated.model_dump(mode="json"),
            "revision_count": revision_count,
            "human_feedback": None,
            "current_node": "generate",
            "status": "RUNNING",
            "history": _append_history(state, "generate"),
        }

    def review_node(state: AgentState) -> AgentState:
        content = state.get("generated_content") or {}
        caption = content.get("caption", "")
        hashtags = content.get("hashtags", [])
        cta = content.get("call_to_action", "")
        platform = Platform(state["platform"])
        max_chars = PLATFORM_MAX_CHARS[platform]

        issues: list[str] = []
        score = 1.0

        if not caption.strip() or len(caption) > max_chars:
            issues.append(f"Caption violates {platform.value} limit ({max_chars} chars).")
            score -= 0.4
        if not cta.strip():
            issues.append("Missing clear call to action.")
            score -= 0.25
        if len(hashtags) == 0:
            issues.append("Include at least one relevant hashtag.")
            score -= 0.2

        return {
            "review_score": max(0.0, round(score, 2)),
            "review_feedback": " ".join(issues) if issues else "",
            "current_node": "review",
            "status": "RUNNING",
            "history": _append_history(state, "review"),
        }

    def human_approval_node(state: AgentState) -> AgentState:
        # Pause execution and persist state until a human decides via /resume.
        resume_payload = interrupt(
            {
                "message": "Human approval required before scheduling or publishing.",
                "platform": state["platform"],
                "generated_content": state.get("generated_content"),
                "review_score": state.get("review_score"),
                "revision_count": state.get("revision_count", 0),
            }
        )
        decision = (resume_payload or {}).get("decision", "rejected")
        feedback = (resume_payload or {}).get("feedback")

        return {
            "human_decision": decision,
            "human_feedback": feedback,
            "current_node": "human_approval",
            "status": "RUNNING" if decision == "approved" else "REVISING",
            "history": _append_history(state, f"human_approval:{decision}"),
        }

    def schedule_node(state: AgentState) -> AgentState:
        if state.get("human_decision") != "approved":
            return {
                "schedule_ready": False,
                "publish_status": "BLOCKED_UNAPPROVED",
                "status": "FAILED",
                "current_node": "schedule",
                "history": _append_history(state, "schedule:blocked"),
            }
        return {
            "schedule_ready": True,
            "current_node": "schedule",
            "status": "RUNNING",
            "history": _append_history(state, "schedule"),
        }

    def publish_node(state: AgentState) -> AgentState:
        # Express + BullMQ perform the actual scheduled API publish with idempotency locks.
        return {
            "publish_status": "READY_FOR_BULLMQ_DISPATCH",
            "current_node": "publish",
            "status": "COMPLETED",
            "history": _append_history(state, "publish"),
        }

    return {
        "research": research_node,
        "strategy": strategy_node,
        "generate": generate_node,
        "review": review_node,
        "human_approval": human_approval_node,
        "schedule": schedule_node,
        "publish": publish_node,
    }
