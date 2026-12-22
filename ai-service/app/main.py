"""FastAPI application factory for SocialPilot AI Service."""

from __future__ import annotations

import logging
import uuid
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import __version__
from app.api.health import router as health_router
from app.api.internal import router as internal_router
from app.api.workflows import router as workflows_router
from app.core.config import Settings, get_settings
from app.graph.checkpointer import create_checkpointer
from app.graph.workflow import build_workflow
from app.llm.factory import get_llm_provider

logger = logging.getLogger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or get_settings()
    logging.basicConfig(level=cfg.log_level)

    application = FastAPI(
        title=cfg.app_name,
        version=__version__,
        docs_url=None if cfg.app_env == "production" else "/docs",
        redoc_url=None if cfg.app_env == "production" else "/redoc",
    )
    application.state.settings = cfg
    checkpointer = create_checkpointer(cfg)
    application.state.checkpointer = checkpointer
    application.state.workflow = build_workflow(
        checkpointer=checkpointer,
        provider_factory=lambda: get_llm_provider(cfg),
    )

    @application.middleware("http")
    async def request_id_middleware(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        req_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = req_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = req_id
        return response

    @application.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content={
                "error": {
                    "code": "validation_error",
                    "message": "AI request validation failed.",
                    "details": exc.errors(),
                },
                "request_id": getattr(request.state, "request_id", None),
            },
        )

    @application.exception_handler(StarletteHTTPException)
    async def http_error_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {"code": f"http_{exc.status_code}", "message": str(exc.detail)},
                "request_id": getattr(request.state, "request_id", None),
            },
        )

    application.include_router(health_router)
    application.include_router(internal_router)
    application.include_router(workflows_router)
    return application


app = create_app()
