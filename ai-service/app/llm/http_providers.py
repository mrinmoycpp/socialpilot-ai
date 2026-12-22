"""Lightweight HTTP adapters for OpenAI, Gemini, and Anthropic JSON generation."""

from __future__ import annotations

import json
from typing import Any

import httpx
from pydantic import ValidationError

from app.llm.base import LLMProviderError
from app.llm.prompts import build_system_prompt, build_user_prompt
from app.schemas.content import GenerateContentRequest, GeneratedContentResponse


def _parse_structured_output(
    raw_text: str,
    *,
    request: GenerateContentRequest,
    provider_name: str,
) -> GeneratedContentResponse:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`").removeprefix("json").strip()
    try:
        payload: dict[str, Any] = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise LLMProviderError(f"{provider_name} returned invalid JSON.") from exc

    payload["platform"] = request.platform.value
    payload["provider"] = provider_name
    payload["is_mock"] = False

    try:
        return GeneratedContentResponse.model_validate(payload)
    except ValidationError as exc:
        raise LLMProviderError(f"{provider_name} output failed schema validation.") from exc


class OpenAIProvider:
    name = "openai"

    def __init__(self, api_key: str, model: str = "gpt-4o-mini", timeout: float = 25.0) -> None:
        self.api_key = api_key
        self.model = model
        self.timeout = timeout

    def generate(self, request: GenerateContentRequest) -> GeneratedContentResponse:
        try:
            response = httpx.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {self.api_key}"},
                json={
                    "model": self.model,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": build_system_prompt(request.platform)},
                        {"role": "user", "content": build_user_prompt(request)},
                    ],
                    "temperature": 0.7,
                },
                timeout=self.timeout,
            )
            response.raise_for_status()
            raw_text = response.json()["choices"][0]["message"]["content"]
        except (httpx.HTTPError, KeyError, IndexError) as exc:
            raise LLMProviderError("OpenAI request failed.") from exc

        return _parse_structured_output(raw_text, request=request, provider_name=self.name)


class GeminiProvider:
    name = "gemini"

    def __init__(
        self, api_key: str, model: str = "gemini-2.0-flash", timeout: float = 25.0
    ) -> None:
        self.api_key = api_key
        self.model = model
        self.timeout = timeout

    def generate(self, request: GenerateContentRequest) -> GeneratedContentResponse:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"
        )
        try:
            response = httpx.post(
                url,
                headers={"x-goog-api-key": self.api_key},
                json={
                    "systemInstruction": {
                        "parts": [{"text": build_system_prompt(request.platform)}]
                    },
                    "contents": [{"parts": [{"text": build_user_prompt(request)}]}],
                    "generationConfig": {
                        "responseMimeType": "application/json",
                        "temperature": 0.7,
                    },
                },
                timeout=self.timeout,
            )
            response.raise_for_status()
            raw_text = response.json()["candidates"][0]["content"]["parts"][0]["text"]
        except (httpx.HTTPError, KeyError, IndexError) as exc:
            raise LLMProviderError("Gemini request failed.") from exc

        return _parse_structured_output(raw_text, request=request, provider_name=self.name)


class AnthropicProvider:
    name = "anthropic"

    def __init__(
        self,
        api_key: str,
        model: str = "claude-3-5-sonnet-latest",
        timeout: float = 25.0,
    ) -> None:
        self.api_key = api_key
        self.model = model
        self.timeout = timeout

    def generate(self, request: GenerateContentRequest) -> GeneratedContentResponse:
        try:
            response = httpx.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": self.api_key,
                    "anthropic-version": "2023-06-01",
                },
                json={
                    "model": self.model,
                    "max_tokens": 1024,
                    "system": build_system_prompt(request.platform),
                    "messages": [{"role": "user", "content": build_user_prompt(request)}],
                },
                timeout=self.timeout,
            )
            response.raise_for_status()
            raw_text = response.json()["content"][0]["text"]
        except (httpx.HTTPError, KeyError, IndexError) as exc:
            raise LLMProviderError("Anthropic request failed.") from exc

        return _parse_structured_output(raw_text, request=request, provider_name=self.name)
