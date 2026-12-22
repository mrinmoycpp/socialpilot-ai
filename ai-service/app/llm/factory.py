"""Factory selecting the configured LLM provider adapter."""

from __future__ import annotations

from app.core.config import Settings
from app.llm.base import LLMProvider, LLMProviderError
from app.llm.http_providers import AnthropicProvider, GeminiProvider, OpenAIProvider
from app.llm.mock_provider import MockLLMProvider


def get_llm_provider(settings: Settings) -> LLMProvider:
    if settings.llm_provider == "mock":
        return MockLLMProvider()

    if settings.llm_provider == "openai":
        if not settings.openai_api_key:
            raise LLMProviderError("OPENAI_API_KEY is required when LLM_PROVIDER=openai.")
        return OpenAIProvider(api_key=settings.openai_api_key, model=settings.openai_model)

    if settings.llm_provider == "gemini":
        if not settings.gemini_api_key:
            raise LLMProviderError("GEMINI_API_KEY is required when LLM_PROVIDER=gemini.")
        return GeminiProvider(api_key=settings.gemini_api_key, model=settings.gemini_model)

    if settings.llm_provider == "anthropic":
        if not settings.anthropic_api_key:
            raise LLMProviderError("ANTHROPIC_API_KEY is required when LLM_PROVIDER=anthropic.")
        return AnthropicProvider(api_key=settings.anthropic_api_key, model=settings.anthropic_model)

    raise LLMProviderError(f"Unsupported LLM provider: {settings.llm_provider}")
