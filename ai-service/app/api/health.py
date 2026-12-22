"""Health probe endpoints for the AI service."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app import __version__
from app.core.config import Settings
from app.core.security import get_app_settings

router = APIRouter(prefix="/health", tags=["Health"])


@router.get("/live")
def live() -> dict[str, str]:
    return {"status": "ok", "service": "socialpilot-ai-service", "version": __version__}


@router.get("/ready")
def ready(settings: Settings = Depends(get_app_settings)) -> dict[str, str]:
    return {
        "status": "ok",
        "llm_provider": settings.llm_provider,
        "postgres_checkpointer": "enabled" if settings.use_postgres_checkpointer else "disabled",
    }
