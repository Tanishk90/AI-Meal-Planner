from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, build_cors_origin_regex, get_settings
from app.database import Base, SessionLocal, engine
from app.routers import planner, recipes, scan
from app.seed_data import seed_database


def create_app(settings_override: Settings | None = None) -> FastAPI:
    settings = settings_override or get_settings()

    @asynccontextmanager
    async def app_lifespan(_: FastAPI):
        if settings.auto_init_db:
            Base.metadata.create_all(bind=engine)
            db = SessionLocal()
            try:
                seed_database(db)
            finally:
                db.close()
        yield

    app = FastAPI(
        title="Fridge to Feast API",
        description="Identify visible fridge ingredients, rank matching recipes, and plan weekly meals.",
        version="1.0.0",
        lifespan=app_lifespan,
    )

    exact_origins = [o for o in settings.frontend_origins if "*" not in o]
    default_origins = (
        "http://localhost:3000",
        "http://localhost:5173",
        "https://ai-meal-planner-j40qrkoqc-self-a63d.vercel.app",
    )
    if "*" not in settings.frontend_origins:
        for origin in default_origins:
            if origin not in exact_origins:
                exact_origins.append(origin)

    allow_all = "*" in settings.frontend_origins
    origin_regex = (
        None
        if allow_all
        else build_cors_origin_regex(
            settings.frontend_origins,
            allow_vercel_origins=settings.allow_vercel_origins,
            extra_regex=settings.frontend_origin_regex,
        )
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"] if allow_all else exact_origins,
        allow_origin_regex=origin_regex,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(scan.router)
    app.include_router(recipes.router)
    app.include_router(planner.router)

    @app.get("/api/health")
    def health_check():
        ai_configured = bool(settings.gemini_api_key or settings.openai_api_key)
        return {
            "status": "ok",
            "ai_configured": ai_configured,
            "mode": "ai" if ai_configured else "demo",
        }

    return app


app = create_app()
