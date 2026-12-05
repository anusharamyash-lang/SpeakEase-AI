from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.ai.errors import AINotConfigured, AIProviderError
from app.ai.provider import provider
from app.api import auth, challenges, chat, evaluation, pronunciation, progress, roleplay, speech, vocabulary
from app.api.speaking import router as speaking_router
from app.api.ws import speaking_socket
from app.core.config import settings
from app.database.base import Base
from app.database.session import SessionLocal, engine, wait_for_database
from app.services.repository import seed_scenarios

import app.models  # noqa: F401


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.environment.lower() == "production" and settings.jwt_secret == "dev-change-me":
        raise RuntimeError("Set JWT_SECRET before starting SpeakEase in production.")
    wait_for_database()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_scenarios(db)
    finally:
        db.close()
    yield


app = FastAPI(title="SpeakEase AI", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list or ["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-TTS-Engine"],
)


@app.exception_handler(AINotConfigured)
async def not_configured(_, exc: AINotConfigured):
    return JSONResponse(status_code=503, content={"detail": str(exc), "code": "not_configured"})


@app.exception_handler(AIProviderError)
async def provider_failed(_, exc: AIProviderError):
    return JSONResponse(status_code=502, content={"detail": str(exc), "code": "provider_error"})


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "llm": provider.configured,
        "speech_to_text": provider.configured,
        "text_to_speech": settings.tts_configured or settings.pronunciation_configured,
        "pronunciation": settings.pronunciation_configured,
        "tts_provider": (
            "azure" if settings.pronunciation_configured
            else "openai" if settings.effective_tts_key
            else "browser_fallback"
        ),
    }


app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(chat.router, prefix="/api/chat", tags=["chat"])
app.include_router(speaking_router, prefix="/api/speaking", tags=["speaking"])
app.include_router(roleplay.router, prefix="/api/roleplay", tags=["roleplay"])
app.include_router(evaluation.router, prefix="/api/evaluation", tags=["evaluation"])
app.include_router(vocabulary.router, prefix="/api/vocabulary", tags=["vocabulary"])
app.include_router(progress.router, prefix="/api/progress", tags=["progress"])
app.include_router(challenges.router, prefix="/api/challenges", tags=["challenges"])
app.include_router(speech.router, prefix="/api/speech", tags=["speech"])
app.include_router(pronunciation.router, prefix="/api/pronunciation", tags=["pronunciation"])
app.websocket("/ws/speaking")(speaking_socket)
