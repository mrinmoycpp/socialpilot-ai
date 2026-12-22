"""Validated runtime configuration for the FastAPI AI service."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_INTERNAL_KEY = "change-me-internal-shared-secret"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "SocialPilot AI Service"
    app_env: Literal["development", "test", "production"] = "development"
    port: int = Field(default=8001, ge=1, le=65535)
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    # Shared secret header verified on every /internal/* request from Express
    internal_api_key: str = Field(default=DEFAULT_INTERNAL_KEY, min_length=8)

    # PostgreSQL checkpoint store (enabled in Phase 11)
    database_url: str = "postgresql://postgres:postgres@localhost:5432/socialpilot_ai"
    use_postgres_checkpointer: bool = False

    # LLM Provider configuration (used starting in Phase 10)
    llm_provider: Literal["mock", "openai", "gemini", "anthropic"] = "mock"
    openai_api_key: str | None = None
    openai_model: str = "gpt-4o-mini"
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.0-flash"
    anthropic_api_key: str | None = None
    anthropic_model: str = "claude-3-5-sonnet-latest"

    @model_validator(mode="after")
    def validate_production_secret(self) -> Settings:
        if self.app_env == "production" and self.internal_api_key == DEFAULT_INTERNAL_KEY:
            raise ValueError("INTERNAL_API_KEY must be changed in production.")
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
