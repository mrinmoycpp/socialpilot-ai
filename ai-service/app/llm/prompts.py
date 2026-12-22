"""Platform-aware prompt templates for structured JSON generation."""

from __future__ import annotations

from app.schemas.content import PLATFORM_MAX_CHARS, GenerateContentRequest, Platform

PLATFORM_GUIDANCE: dict[Platform, str] = {
    Platform.X: "Keep the main caption punchy and STRICTLY under 280 characters. Max 3 hashtags.",
    Platform.INSTAGRAM: (
        "Start with a strong scroll-stopping hook, use short readable lines, "
        "and include 5-10 relevant hashtags."
    ),
    Platform.LINKEDIN: (
        "Use a professional, story-driven structure with a clear takeaway, whitespace between "
        "short paragraphs, and 3-5 industry hashtags."
    ),
    Platform.FACEBOOK: (
        "Write conversationally to invite comments and shares. Include a clear community question "
        "or call to action and 2-4 hashtags."
    ),
}


def build_system_prompt(platform: Platform) -> str:
    max_chars = PLATFORM_MAX_CHARS[platform]
    return (
        "You are SocialPilot AI, a senior social media strategist.\n"
        f"Target platform: {platform.value} (max caption length: {max_chars} characters).\n"
        f"Guidelines: {PLATFORM_GUIDANCE[platform]}\n"
        "Respond ONLY with a valid JSON object matching these exact keys:\n"
        "{\n"
        '  "caption": "string",\n'
        '  "hashtags": ["#tag1", "#tag2"],\n'
        '  "call_to_action": "string",\n'
        '  "alternative_captions": ["string", "string"],\n'
        '  "content_suggestions": ["string", "string", "string"]\n'
        "}\n"
        "Do not wrap output in markdown code fences or add commentary."
    )


def build_user_prompt(request: GenerateContentRequest) -> str:
    keywords = ", ".join(request.keywords) if request.keywords else "none specified"
    parts = [
        f"Brand: {request.brand_name}",
        f"Topic: {request.topic}",
        f"Target Audience: {request.target_audience}",
        f"Tone: {request.tone}",
        f"Objective: {request.objective}",
        f"Keywords to weave in naturally: {keywords}",
    ]
    if request.feedback:
        parts.append(f"Revision feedback to address: {request.feedback}")
    return "\n".join(parts)
