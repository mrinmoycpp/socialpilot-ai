"""Constant-time shared-secret authentication for internal Express -> FastAPI calls."""

from __future__ import annotations

import secrets

from fastapi import Depends, Header, HTTPException, Request, status

from app.core.config import Settings

INTERNAL_API_KEY_HEADER = "X-Internal-API-Key"


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


def require_internal_api_key(
    x_internal_api_key: str | None = Header(default=None, alias=INTERNAL_API_KEY_HEADER),
    settings: Settings = Depends(get_app_settings),
) -> None:
    """Reject requests without a matching X-Internal-API-Key header."""
    if not x_internal_api_key or not secrets.compare_digest(
        x_internal_api_key, settings.internal_api_key
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal API key.",
        )
