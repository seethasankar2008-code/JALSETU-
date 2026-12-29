from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import httpx

from ..config import settings


def translate_text(text: str, source_lang: str, target_lang: str) -> dict[str, Any]:
    """
    Translates citizen-submitted text ONLY through a genuinely configured translation
    provider (LibreTranslate or Gemini API). NEVER fabricates a translation.
    """
    if source_lang == target_lang:
        return {
            "status": "completed",
            "translated_text": text,
            "target_language": target_lang,
            "provider": "identity",
            "model": "same_language",
            "translated_at": datetime.now(timezone.utc),
            "message": "Source and target languages match.",
        }

    provider = settings.TRANSLATION_PROVIDER

    if provider == "libretranslate" and settings.LIBRETRANSLATE_URL:
        try:
            payload = {
                "q": text,
                "source": source_lang,
                "target": target_lang,
                "format": "text",
            }
            if settings.LIBRETRANSLATE_API_KEY:
                payload["api_key"] = settings.LIBRETRANSLATE_API_KEY
            with httpx.Client(timeout=15.0) as client:
                r = client.post(f"{settings.LIBRETRANSLATE_URL.rstrip('/')}/translate", json=payload)
                r.raise_for_status()
                out = r.json().get("translatedText")
            if not out:
                raise ValueError("Empty translation returned")
            return {
                "status": "completed",
                "translated_text": out,
                "target_language": target_lang,
                "provider": "LibreTranslate",
                "model": settings.LIBRETRANSLATE_URL,
                "translated_at": datetime.now(timezone.utc),
                "message": "Translated via configured LibreTranslate endpoint.",
            }
        except Exception as exc:
            return {
                "status": "failed",
                "translated_text": None,
                "target_language": target_lang,
                "provider": "LibreTranslate",
                "model": settings.LIBRETRANSLATE_URL,
                "translated_at": None,
                "message": f"Translation failed: {str(exc)[:240]}",
            }

    if provider == "gemini" and settings.GEMINI_API_KEY:
        try:
            lang_label = "natural, formal Tamil (தமிழ்)" if target_lang == "ta" else "clear English"
            endpoint = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{settings.GEMINI_VISION_MODEL}:generateContent?key={settings.GEMINI_API_KEY}"
            )
            payload = {
                "contents": [{
                    "parts": [{
                        "text": (
                            f"Translate the following citizen water-issue report accurately into {lang_label}. "
                            "Do not add extra facts, judgments, or commentary. Output ONLY the translated text.\n\n"
                            f"{text}"
                        )
                    }]
                }],
                "generationConfig": {"temperature": 0.1},
            }
            with httpx.Client(timeout=20.0) as client:
                r = client.post(endpoint, json=payload)
                r.raise_for_status()
                data = r.json()
            out = data["candidates"][0]["content"]["parts"][0]["text"].strip()
            return {
                "status": "completed",
                "translated_text": out,
                "target_language": target_lang,
                "provider": "Google Gemini API",
                "model": settings.GEMINI_VISION_MODEL,
                "translated_at": datetime.now(timezone.utc),
                "message": "Translated via configured Gemini API.",
            }
        except Exception as exc:
            return {
                "status": "failed",
                "translated_text": None,
                "target_language": target_lang,
                "provider": "Google Gemini API",
                "model": settings.GEMINI_VISION_MODEL,
                "translated_at": None,
                "message": f"Translation failed: {str(exc)[:240]}",
            }

    return {
        "status": "unavailable",
        "translated_text": None,
        "target_language": target_lang,
        "provider": "none",
        "model": None,
        "translated_at": None,
        "message": (
            "No live translation provider is configured (set TRANSLATION_PROVIDER=libretranslate "
            "or TRANSLATION_PROVIDER=gemini with valid credentials in .env). Original text is preserved verbatim."
        ),
    }


def get_translation_status() -> dict[str, Any]:
    configured = (
        (settings.TRANSLATION_PROVIDER == "libretranslate" and bool(settings.LIBRETRANSLATE_URL))
        or (settings.TRANSLATION_PROVIDER == "gemini" and bool(settings.GEMINI_API_KEY))
    )
    return {
        "provider": settings.TRANSLATION_PROVIDER if configured else "none",
        "configured": configured,
        "model": settings.GEMINI_VISION_MODEL if settings.TRANSLATION_PROVIDER == "gemini" and configured else None,
        "note": (
            "Live translation provider configured."
            if configured
            else "Translation integration pending. Original citizen text is always preserved without fabricated translations."
        ),
    }
