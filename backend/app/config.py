from __future__ import annotations

import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR.parent / ".env")
load_dotenv(BASE_DIR / ".env")


class Settings:
    APP_NAME: str = "JALSETU AI"
    APP_VERSION: str = "1.0.0"
    APP_ENV: str = os.getenv("APP_ENV", "development")

    SECRET_KEY: str = os.getenv("SECRET_KEY") or secrets.token_urlsafe(48)
    TOKEN_TTL_SECONDS: int = int(os.getenv("TOKEN_TTL_SECONDS", str(60 * 60 * 12)))

    DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{(BASE_DIR / 'jalsetu.db').as_posix()}")

    UPLOAD_DIR: Path = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "uploads")))
    MAX_UPLOAD_BYTES: int = int(os.getenv("MAX_UPLOAD_BYTES", str(8 * 1024 * 1024)))
    ALLOWED_IMAGE_EXTS: set[str] = {".jpg", ".jpeg", ".png", ".webp"}
    ALLOWED_AUDIO_EXTS: set[str] = {".webm", ".ogg", ".wav", ".mp3", ".m4a"}

    CORS_ORIGINS: list[str] = [
        o.strip()
        for o in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
        ).split(",")
        if o.strip()
    ]

    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_VISION_MODEL: str = os.getenv("GEMINI_VISION_MODEL", "gemini-2.5-flash").strip()

    TRANSLATION_PROVIDER: str = os.getenv("TRANSLATION_PROVIDER", "none").strip().lower()
    LIBRETRANSLATE_URL: str = os.getenv("LIBRETRANSLATE_URL", "").strip()
    LIBRETRANSLATE_API_KEY: str = os.getenv("LIBRETRANSLATE_API_KEY", "").strip()


settings = Settings()
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
(settings.UPLOAD_DIR / "reports").mkdir(parents=True, exist_ok=True)
(settings.UPLOAD_DIR / "vision").mkdir(parents=True, exist_ok=True)
