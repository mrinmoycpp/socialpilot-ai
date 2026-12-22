"""Internal v1 endpoints (callable only by the Express backend)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from app import __version__
from app.core.config import Settings
from app.core.security import get_app_settings, require_internal_api_key
from app.llm.base import LLMProviderError
from app.llm.factory import get_llm_provider
from app.schemas.content import GenerateContentRequest, GeneratedContentResponse

router = APIRouter(
    prefix="/internal/v1",
    tags=["Internal"],
    dependencies=[Depends(require_internal_api_key)],
)


@router.get("/status")
def service_status(settings: Settings = Depends(get_app_settings)) -> dict[str, str]:
    return {
        "status": "ready",
        "version": __version__,
        "llm_provider": settings.llm_provider,
    }


@router.post("/content/generate", response_model=GeneratedContentResponse)
def generate_content(
    payload: GenerateContentRequest,
    settings: Settings = Depends(get_app_settings),
) -> GeneratedContentResponse:
    """Generate structured social media content via the configured LLM provider."""
    try:
        provider = get_llm_provider(settings)
        return provider.generate(payload)
    except LLMProviderError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc
