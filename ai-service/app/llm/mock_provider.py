"""Deterministic mock LLM provider for local development and tests."""

from __future__ import annotations

from app.schemas.content import (
    PLATFORM_MAX_CHARS,
    GenerateContentRequest,
    GeneratedContentResponse,
    Platform,
)


class MockLLMProvider:
    """Produces realistic structured drafts with zero API keys or external calls."""

    name = "mock"

    def generate(self, request: GenerateContentRequest) -> GeneratedContentResponse:
        max_chars = PLATFORM_MAX_CHARS[request.platform]
        kw_tags = [f"#{kw.replace(' ', '')}" for kw in request.keywords[:4]]
        base_tags = kw_tags or [f"#{request.platform.value.title()}", "#SocialPilotAI"]

        if request.platform == Platform.X:
            caption = (
                f"{request.brand_name}: {request.topic}. "
                f"Built for {request.target_audience} ({request.tone.lower()})."
            )
            if request.feedback:
                caption = f"{caption} [Revised]"
            caption = caption[:max_chars]
        else:
            feedback_note = (
                f"\n\nUpdated with your note: {request.feedback}" if request.feedback else ""
            )
            caption = (
                f"{request.topic} — a fresh take from {request.brand_name}.\n\n"
                f"Designed for {request.target_audience} with a {request.tone.lower()} voice, "
                f"focused on {request.objective.lower()}.{feedback_note}"
            )[:max_chars]

        return GeneratedContentResponse(
            platform=request.platform,
            caption=caption,
            hashtags=base_tags,
            call_to_action=f"Learn more about {request.brand_name} and share your thoughts below!",
            alternative_captions=[
                f"Quick insight for {request.target_audience}: {request.topic}."[:max_chars],
                f"Why {request.topic} matters right now for {request.target_audience}."[:max_chars],
            ],
            content_suggestions=[
                f"Turn '{request.topic}' into a 3-slide carousel.",
                f"Record a 30-second founder tip for {request.target_audience}.",
                "Run a follow-up poll asking your audience's biggest challenge.",
            ],
            provider=self.name,
            is_mock=True,
        )
