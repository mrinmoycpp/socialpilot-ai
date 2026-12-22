"""Protocol and error types for swappable LLM providers."""

from __future__ import annotations

from typing import Protocol

from app.schemas.content import GenerateContentRequest, GeneratedContentResponse


class LLMProviderError(Exception):
    """Raised when an LLM provider fails or returns invalid structured output."""


class LLMProvider(Protocol):
    name: str

    def generate(self, request: GenerateContentRequest) -> GeneratedContentResponse:
        """Generate structured social media content validated by Pydantic."""
        ...
