"""Tests for LLM providers, prompt rules, and structured output validation."""

from __future__ import annotations

import json
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.llm.base import LLMProviderError
from app.llm.factory import get_llm_provider
from app.llm.http_providers import GeminiProvider, OpenAIProvider
from app.llm.prompts import build_system_prompt, build_user_prompt
from app.main import create_app
from app.schemas.content import GenerateContentRequest, Platform

API_KEY = "test-shared-secret-key"


def _sample_request(platform: Platform = Platform.X) -> GenerateContentRequest:
    return GenerateContentRequest(
        topic="How automated publishing saves indie hackers 10 hours a week",
        brand_name="SocialPilot AI",
        target_audience="Indie hackers and solo founders",
        platform=platform,
        tone="Energetic and practical",
        objective="Drive trial signups",
        keywords=["AI automation", "BuildInPublic"],
    )


def test_prompts_include_platform_constraints() -> None:
    req = _sample_request(Platform.X)
    assert "280" in build_system_prompt(Platform.X)
    user_prompt = build_user_prompt(req)
    assert "SocialPilot AI" in user_prompt
    assert "AI automation" in user_prompt


def test_generate_endpoint_mock_provider_enforces_x_limit() -> None:
    settings = Settings(app_env="test", internal_api_key=API_KEY, llm_provider="mock")
    client = TestClient(create_app(settings))

    resp = client.post(
        "/internal/v1/content/generate",
        headers={"X-Internal-API-Key": API_KEY},
        json=_sample_request(Platform.X).model_dump(mode="json"),
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["platform"] == "X"
    assert len(body["caption"]) <= 280
    assert body["is_mock"] is True
    assert body["provider"] == "mock"
    assert len(body["alternative_captions"]) == 2
    assert len(body["content_suggestions"]) == 3
    assert all(tag.startswith("#") for tag in body["hashtags"])


def test_factory_rejects_missing_api_key() -> None:
    settings = Settings(app_env="test", llm_provider="openai", openai_api_key=None)
    with pytest.raises(LLMProviderError, match="OPENAI_API_KEY"):
        get_llm_provider(settings)


def test_openai_provider_validates_structured_json(monkeypatch) -> None:
    class _FakeResponse:
        def __init__(self, content: str) -> None:
            self._content = content

        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict[str, Any]:
            return {"choices": [{"message": {"content": self._content}}]}

    valid_json = json.dumps(
        {
            "caption": "Ship posts like code!",
            "hashtags": ["DevTools", "#SaaS"],
            "call_to_action": "Try SocialPilot AI today.",
            "alternative_captions": ["Alt 1", "Alt 2"],
            "content_suggestions": ["Tip 1"],
        }
    )
    monkeypatch.setattr(httpx, "post", lambda *args, **kwargs: _FakeResponse(valid_json))
    result = OpenAIProvider(api_key="sk-test").generate(_sample_request(Platform.LINKEDIN))
    assert result.is_mock is False
    assert result.hashtags == ["#DevTools", "#SaaS"]

    monkeypatch.setattr(httpx, "post", lambda *args, **kwargs: _FakeResponse("not valid json"))
    with pytest.raises(LLMProviderError, match="invalid JSON"):
        OpenAIProvider(api_key="sk-test").generate(_sample_request(Platform.LINKEDIN))


def test_gemini_provider_sends_key_in_header_not_query_string(monkeypatch) -> None:
    captured: dict[str, Any] = {}

    class _FakeGeminiResponse:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict[str, Any]:
            return {
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": json.dumps(
                                        {
                                            "caption": "Gemini live draft!",
                                            "hashtags": ["Gemini", "AI"],
                                            "call_to_action": "Try it now.",
                                            "alternative_captions": ["Alt 1"],
                                            "content_suggestions": ["Tip 1"],
                                        }
                                    )
                                }
                            ]
                        }
                    }
                ]
            }

    def _fake_post(url: str, **kwargs: Any) -> _FakeGeminiResponse:
        captured["url"] = url
        captured["kwargs"] = kwargs
        return _FakeGeminiResponse()

    monkeypatch.setattr(httpx, "post", _fake_post)
    result = GeminiProvider(api_key="gem-secret-key").generate(_sample_request(Platform.LINKEDIN))

    assert result.provider == "gemini"
    assert result.is_mock is False
    assert result.hashtags == ["#Gemini", "#AI"]
    assert "gem-secret-key" not in captured["url"]
    assert "params" not in captured["kwargs"]
    assert captured["kwargs"]["headers"]["x-goog-api-key"] == "gem-secret-key"
