import os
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
        default_factory=lambda: [
            origin.strip().rstrip("/")
            for origin in os.getenv("FRONTEND_ORIGINS", "http://localhost:3000").split(",")
            if origin.strip()
        ]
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
