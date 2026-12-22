"""StateGraph assembly for the autonomous SocialPilot AI agent workflow."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from langgraph.graph import END, START, StateGraph

from app.graph.nodes import make_nodes
from app.graph.state import AgentState
from app.llm.base import LLMProvider

REVIEW_PASS_THRESHOLD = 0.75


def route_after_review(state: AgentState) -> str:
    """Loop back to generate if review score is low and revision budget remains."""
    score = float(state.get("review_score", 1.0))
    revisions = int(state.get("revision_count", 0))
    max_revisions = int(state.get("max_revisions", 2))

    if score < REVIEW_PASS_THRESHOLD and revisions < max_revisions:
        return "generate"
    return "human_approval"


def route_after_approval(state: AgentState) -> str:
    """Proceed to scheduling only when a human explicitly approves."""
    decision = state.get("human_decision")
    if decision == "approved":
        return "schedule"
    return "generate"


def build_workflow(checkpointer: Any, provider_factory: Callable[[], LLMProvider]) -> Any:
    """Compile the LangGraph workflow with persistent checkpointing."""
    nodes = make_nodes(provider_factory)

    graph = StateGraph(AgentState)
    graph.add_node("research", nodes["research"])
    graph.add_node("strategy", nodes["strategy"])
    graph.add_node("generate", nodes["generate"])
    graph.add_node("review", nodes["review"])
    graph.add_node("human_approval", nodes["human_approval"])
    graph.add_node("schedule", nodes["schedule"])
    graph.add_node("publish", nodes["publish"])

    graph.add_edge(START, "research")
    graph.add_edge("research", "strategy")
    graph.add_edge("strategy", "generate")
    graph.add_edge("generate", "review")

    graph.add_conditional_edges(
        "review",
        route_after_review,
        {"generate": "generate", "human_approval": "human_approval"},
    )
    graph.add_conditional_edges(
        "human_approval",
        route_after_approval,
        {"schedule": "schedule", "generate": "generate"},
    )

    graph.add_edge("schedule", "publish")
    graph.add_edge("publish", END)

    return graph.compile(checkpointer=checkpointer)
