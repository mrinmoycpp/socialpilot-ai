"""Checkpointer factory (MemorySaver locally, PostgreSQL in production)."""

from __future__ import annotations

from typing import Any

from langgraph.checkpoint.memory import MemorySaver

from app.core.config import Settings


def create_checkpointer(settings: Settings) -> Any:
    """Create the LangGraph checkpoint saver.

    Uses PostgreSQL when USE_POSTGRES_CHECKPOINTER=true so interrupted
    human-in-the-loop workflows survive restarts. Falls back to MemorySaver
    for local development and automated tests.
    """
    if settings.use_postgres_checkpointer:
        from langgraph.checkpoint.postgres import PostgresSaver  # type: ignore[import-not-found]
        from psycopg import Connection  # type: ignore[import-not-found]

        conn = Connection.connect(settings.database_url, autocommit=True)
        saver = PostgresSaver(conn)
        saver.setup()
        return saver

    return MemorySaver()
