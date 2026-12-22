"""Structured Pydantic schemas for AI social media content generation."""

from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, Field, field_validator


class Platform(StrEnum):
    INSTAGRAM = "INSTAGRAM"
    FACEBOOK = "FACEBOOK"
    LINKEDIN = "LINKEDIN"
    X = "X"


PLATFORM_MAX_CHARS: dict[Platform, int] = {
    Platform.X: 280,
    Platform.INSTAGRAM: 2200,
    Platform.LINKEDIN: 3000,
    Platform.FACEBOOK: 63206,
}


class GenerateContentRequest(BaseModel):
    topic: str = Field(min_length=3, max_length=255)
    brand_name: str = Field(min_length=1, max_length=120)
    target_audience: str = Field(min_length=2, max_length=255)
    platform: Platform
    tone: str = Field(min_length=2, max_length=80)
    objective: str = Field(min_length=2, max_length=150)
    keywords: list[str] = Field(default_factory=list, max_length=20)
    feedback: str | None = Field(default=None, max_length=1000)

    @field_validator("topic", "brand_name", "target_audience", "tone", "objective")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("keywords")
    @classmethod
    def clean_keywords(cls, values: list[str]) -> list[str]:
        return [item.strip() for item in values if item.strip()]


class GeneratedContentResponse(BaseModel):
    platform: Platform
    caption: str = Field(min_length=1, max_length=5000)
    hashtags: list[str] = Field(default_factory=list, max_length=30)
    call_to_action: str = Field(min_length=1, max_length=255)
    alternative_captions: list[str] = Field(default_factory=list, max_length=5)
    content_suggestions: list[str] = Field(default_factory=list, max_length=5)
    provider: str
    is_mock: bool = False

    @field_validator("hashtags")
    @classmethod
    def normalize_hashtags(cls, tags: list[str]) -> list[str]:
        normalized: list[str] = []
        for raw in tags:
            cleaned = raw.strip().replace(" ", "")
            if not cleaned:
                continue
            normalized.append(cleaned if cleaned.startswith("#") else f"#{cleaned}")
        return normalized
