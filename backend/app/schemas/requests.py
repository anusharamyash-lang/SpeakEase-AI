from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class ProfileIn(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
    native_language: str | None = Field(default=None, max_length=80)
    recording_consent: bool | None = None


class PreferencesIn(BaseModel):
    level: str | None = None
    accent: str | None = None
    openai_voice: str | None = None
    voice_gender: str | None = None
    correction_mode: str | None = None
    theme: str | None = None
    default_personality: str | None = None
    captions: bool | None = None


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: UUID | None = None


class SessionStartIn(BaseModel):
    scenario_key: str | None = None
    level: str | None = None
    accent: str | None = None
    personality: str | None = None
    correction_mode: str | None = None
    duration_minutes: int | None = None
    mode: str = "voice"


class SessionEndIn(BaseModel):
    session_id: UUID


class SpeakIn(BaseModel):
    text: str = Field(min_length=1, max_length=1800)
    conversation_id: UUID | None = None


class PracticeIn(BaseModel):
    word: str = Field(min_length=1, max_length=80)
    audio_base64: str = Field(min_length=20)


class VocabularyIn(BaseModel):
    word: str = Field(min_length=1, max_length=80)
    meaning: str | None = None
    pronunciation: str | None = None
    part_of_speech: str | None = None
    synonyms: list[str] = []
    antonyms: list[str] = []
    example: str | None = None


class VocabularyStatusIn(BaseModel):
    status: str


class ChallengeCompleteIn(BaseModel):
    exercise_id: UUID
    response_text: str = Field(min_length=1, max_length=5000)


class LookupIn(BaseModel):
    word: str = Field(min_length=1, max_length=80)
