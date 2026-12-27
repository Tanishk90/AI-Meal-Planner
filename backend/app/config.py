import os
import re
from dataclasses import dataclass, field
from dotenv import load_dotenv

load_dotenv()


def normalize_database_url(raw_url: str) -> str:
    """Ensure PostgreSQL URLs work cleanly with SQLAlchemy + psycopg v3."""
    url = raw_url.strip()
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://") and "+psycopg" not in url:
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


def parse_frontend_origins(raw_origins: str) -> list[str]:
    """Parse comma-separated origins, stripping accidental quotes, spaces, and trailing slashes."""
    origins: list[str] = []
    for item in raw_origins.split(","):
        cleaned = item.strip().strip("\"'").rstrip("/")
        if cleaned and cleaned not in origins:
            origins.append(cleaned)
    return origins


def build_cors_origin_regex(
    origins: list[str],
    allow_vercel_origins: bool = True,
    extra_regex: str = "",
) -> str | None:
    """Build a combined regex allowing Vercel deployment URLs and any wildcard entries."""
    patterns: list[str] = []
    if allow_vercel_origins:
        patterns.append(r"https://(?:[a-zA-Z0-9-]+\.)+vercel\.app")
    if extra_regex.strip():
        patterns.append(extra_regex.strip())
    for origin in origins:
        if "*" in origin and origin != "*":
            escaped = re.escape(origin).replace(r"\*", r"[a-zA-Z0-9.-]+")
            patterns.append(escaped)
    if not patterns:
        return None
    return "^(?:" + "|".join(patterns) + ")$"


@dataclass
class Settings:
    database_url: str = field(
        default_factory=lambda: normalize_database_url(
            os.getenv(
                "DATABASE_URL",
                "postgresql+psycopg://postgres:postgres@localhost:5432/fridge_to_feast",
            )
        )
    )
    frontend_origins: list[str] = field(
        default_factory=lambda: parse_frontend_origins(
            os.getenv("FRONTEND_ORIGINS")
            or os.getenv("FRONTEND_ORIGIN")
            or "http://localhost:3000"
        )
    )
    allow_vercel_origins: bool = field(
        default_factory=lambda: os.getenv("ALLOW_VERCEL_ORIGINS", "true").strip().lower()
        in {"1", "true", "yes"}
    )
    frontend_origin_regex: str = field(
        default_factory=lambda: os.getenv("FRONTEND_ORIGIN_REGEX", "").strip()
    )
    ai_provider: str = field(default_factory=lambda: os.getenv("AI_PROVIDER", "auto").strip().lower())
    gemini_api_key: str = field(default_factory=lambda: os.getenv("GEMINI_API_KEY", "").strip())
    gemini_model: str = field(default_factory=lambda: os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip())
    openai_api_key: str = field(default_factory=lambda: os.getenv("OPENAI_API_KEY", "").strip())
    openai_model: str = field(default_factory=lambda: os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip())
    auto_init_db: bool = field(
        default_factory=lambda: os.getenv("AUTO_INIT_DB", "true").strip().lower() in {"1", "true", "yes"}
    )


def get_settings() -> Settings:
    return Settings()
