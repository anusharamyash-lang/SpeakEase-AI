import base64

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.ai.provider import provider
from app.core.rate_limit import enforce_rate_limit
from app.database.session import get_db
from app.models import User
from app.schemas.requests import SpeakIn
from app.services.deps import get_current_user
from app.services.repository import owned_conversation
from app.speech.engine import synthesize_speech

router = APIRouter()


@router.post("/transcribe")
async def transcribe(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    enforce_rate_limit(f"stt:{user.id}", limit=30)
    audio = await file.read()
    if len(audio) < 800:
        raise HTTPException(status_code=400, detail="That recording was too short to recognize.")
    if len(audio) > 2_500_000:
        raise HTTPException(status_code=413, detail="That recording is too long. Keep a turn under about 20 seconds.")
    result = await provider.transcribe(audio, file.filename or "speech.wav")
    return {"text": result["text"], "duration": result.get("duration")}


@router.post("/speak")
async def speak(body: SpeakIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    enforce_rate_limit(f"tts:{user.id}", limit=40)
    accent = user.preferences.accent
    level = user.preferences.level
    if body.conversation_id:
        conversation = owned_conversation(db, user.id, body.conversation_id)
        accent = conversation.accent
        level = conversation.level
    audio, mime, engine = await synthesize_speech(
        body.text,
        accent=accent,
        level=level,
        voice_gender=user.preferences.voice_gender,
        openai_voice=user.preferences.openai_voice,
    )
    return Response(content=audio, media_type=mime, headers={"X-TTS-Engine": engine})


def decode_audio(payload: str) -> bytes:
    try:
        audio = base64.b64decode(payload, validate=True)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail="The recording could not be read.") from exc
    if len(audio) > 2_500_000:
        raise HTTPException(status_code=413, detail="That recording is too long.")
    return audio
