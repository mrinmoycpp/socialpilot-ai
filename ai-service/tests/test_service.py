"""Pytest suite for Phase 9 FastAPI AI service skeleton and schemas."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import DEFAULT_INTERNAL_KEY, Settings
from app.main import create_app
from app.schemas.content import (
    GenerateContentRequest,
    GeneratedContentResponse,
    Platform,
)


@pytest.fixture
def client() -> TestClient:
    settings = Settings(
        app_env="test", internal_api_key="test-shared-secret-key", llm_provider="mock"
    )
    return TestClient(create_app(settings))


def test_health_endpoints(client: TestClient) -> None:
    live = client.get("/health/live")
    assert live.status_code == 200
    assert live.json()["status"] == "ok"
    assert "X-Request-ID" in live.headers

    ready = client.get("/health/ready")
    assert ready.status_code == 200
    assert ready.json()["llm_provider"] == "mock"


def test_internal_endpoint_requires_valid_api_key(client: TestClient) -> None:
    missing = client.get("/internal/v1/status")
    assert missing.status_code == 401

    wrong = client.get("/internal/v1/status", headers={"X-Internal-API-Key": "wrong-key"})
    assert wrong.status_code == 401

    valid = client.get(
        "/internal/v1/status",
        headers={"X-Internal-API-Key": "test-shared-secret-key"},
    )
    assert valid.status_code == 200
    assert valid.json()["status"] == "ready"


def test_production_rejects_default_internal_key() -> None:
    with pytest.raises(ValidationError, match="INTERNAL_API_KEY"):
        Settings(app_env="production", internal_api_key=DEFAULT_INTERNAL_KEY)


def test_content_schemas_validation_and_hashtag_normalization() -> None:
    req = GenerateContentRequest(
        topic="  Launching AI Agent  ",
        brand_name="Acme AI",
        target_audience="SaaS founders",
        platform=Platform.LINKEDIN,
        tone="Helpful",
        objective="Awareness",
        keywords=[" AI ", "  ", "Automation"],
    )
    assert req.topic == "Launching AI Agent"
    assert req.keywords == ["AI", "Automation"]

    resp = GeneratedContentResponse(
        platform=Platform.LINKEDIN,
        caption="Ship faster with AI.",
        hashtags=["AIAutomation", "#BuildInPublic", " "],
        call_to_action="Try it free today.",
        provider="mock",
        is_mock=True,
    )
    assert resp.hashtags == ["#AIAutomation", "#BuildInPublic"]
