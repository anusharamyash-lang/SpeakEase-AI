from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.rate_limit import enforce_rate_limit
from app.core.security import create_access_token, hash_password, verify_password
from app.database.session import get_db
from app.models import User
from app.schemas.requests import LoginIn, PreferencesIn, ProfileIn, RegisterIn
from app.services.deps import get_current_user
from app.services.repository import create_user, get_user_by_email, list_conversations, user_payload
from app.speech.engine import OPENAI_VOICES

router = APIRouter()

LEVELS = {"beginner", "intermediate", "advanced"}
ACCENTS = {"british", "american"}
CORRECTIONS = {"immediate", "end"}
THEMES = {"dark", "light"}
GENDERS = {"female", "male"}
PERSONALITIES = {"friendly", "professional", "strict"}


@router.post("/register")
def register(body: RegisterIn, db: Session = Depends(get_db)):
    enforce_rate_limit(f"register:{body.email.lower()}", limit=8)
    if get_user_by_email(db, body.email):
        raise HTTPException(status_code=409, detail="An account with that email already exists.")
    user = create_user(db, email=str(body.email), password_hash=hash_password(body.password), full_name=body.full_name)
    return {"access_token": create_access_token(user.id), "token_type": "bearer", "user": user_payload(user)}


@router.post("/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    enforce_rate_limit(f"login:{body.email.lower()}", limit=12)
    user = get_user_by_email(db, str(body.email))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")
    return {"access_token": create_access_token(user.id), "token_type": "bearer", "user": user_payload(user)}


@router.get("/profile")
def profile(user: User = Depends(get_current_user)):
    return user_payload(user)


@router.patch("/profile")
def update_profile(body: ProfileIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    profile = user.profile
    if body.full_name is not None:
        profile.full_name = body.full_name.strip()
    if body.native_language is not None:
        profile.native_language = body.native_language.strip() or "English"
    if body.recording_consent is True and profile.recording_consent_at is None:
        profile.recording_consent_at = datetime.now(timezone.utc)
    if body.recording_consent is False:
        profile.recording_consent_at = None
    db.commit()
    db.refresh(user)
    return user_payload(user)


@router.patch("/preferences")
def update_preferences(body: PreferencesIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prefs = user.preferences
    if body.level is not None:
        if body.level not in LEVELS:
            raise HTTPException(status_code=400, detail="Level must be beginner, intermediate, or advanced.")
        prefs.level = body.level
    if body.accent is not None:
        if body.accent not in ACCENTS:
            raise HTTPException(status_code=400, detail="Accent must be british or american.")
        prefs.accent = body.accent
    if body.openai_voice is not None:
        if body.openai_voice not in OPENAI_VOICES:
            raise HTTPException(status_code=400, detail="That voice is not available.")
        prefs.openai_voice = body.openai_voice
    if body.voice_gender is not None:
        if body.voice_gender not in GENDERS:
            raise HTTPException(status_code=400, detail="Voice gender must be female or male.")
        prefs.voice_gender = body.voice_gender
    if body.correction_mode is not None:
        if body.correction_mode not in CORRECTIONS:
            raise HTTPException(status_code=400, detail="Correction mode must be immediate or end.")
        prefs.correction_mode = body.correction_mode
    if body.theme is not None:
        if body.theme not in THEMES:
            raise HTTPException(status_code=400, detail="Theme must be dark or light.")
        prefs.theme = body.theme
    if body.default_personality is not None:
        if body.default_personality not in PERSONALITIES:
            raise HTTPException(status_code=400, detail="Personality must be friendly, professional, or strict.")
        prefs.default_personality = body.default_personality
    if body.captions is not None:
        prefs.captions = body.captions
    db.commit()
    db.refresh(user)
    return user_payload(user)


@router.delete("/data")
def delete_learning_data(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    for conversation in list_conversations(db, user.id):
        from app.services.repository import delete_conversation

        delete_conversation(db, conversation)
    from app.models import PronunciationAttempt, VocabularyItem

    db.query(VocabularyItem).filter(VocabularyItem.user_id == user.id).delete()
    db.query(PronunciationAttempt).filter(PronunciationAttempt.user_id == user.id).delete()
    from app.models import DailyExercise

    db.query(DailyExercise).filter(DailyExercise.user_id == user.id).delete()
    db.commit()
    return {"deleted": True}
