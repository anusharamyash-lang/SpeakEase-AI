from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.ai.prompts import SCENARIOS
from app.database.session import get_db
from app.models import User
from app.schemas.requests import SessionEndIn, SessionStartIn
from app.services.deps import get_current_user
from app.services.reports import build_report
from app.services.repository import (
    conversation_summary,
    create_conversation,
    list_messages,
    message_payload,
    owned_session,
    save_report,
    session_payload,
    start_session,
)

router = APIRouter()

LEVELS = {"beginner", "intermediate", "advanced"}
ACCENTS = {"british", "american"}
PERSONALITIES = {"friendly", "professional", "strict"}
CORRECTIONS = {"immediate", "end"}
DURATIONS = {3, 5, 10, 15}


def _validated_start(body: SessionStartIn, *, default_mode: str) -> dict:
    if body.scenario_key and body.scenario_key not in SCENARIOS:
        raise HTTPException(status_code=404, detail="That role-play scenario does not exist.")
    if body.level and body.level not in LEVELS:
        raise HTTPException(status_code=400, detail="Level must be beginner, intermediate, or advanced.")
    if body.accent and body.accent not in ACCENTS:
        raise HTTPException(status_code=400, detail="Accent must be british or american.")
    if body.personality and body.personality not in PERSONALITIES:
        raise HTTPException(status_code=400, detail="Personality must be friendly, professional, or strict.")
    if body.correction_mode and body.correction_mode not in CORRECTIONS:
        raise HTTPException(status_code=400, detail="Correction mode must be immediate or end.")
    if body.duration_minutes and body.duration_minutes not in DURATIONS:
        raise HTTPException(status_code=400, detail="Duration must be 3, 5, 10, or 15 minutes.")
    mode = body.mode if body.mode in {"voice", "text"} else default_mode
    return {"mode": mode}


async def finish_session(db: Session, user: User, session_id: UUID) -> dict:
    session = owned_session(db, user.id, session_id)
    if session.status == "completed":
        from app.models import EvaluationResult

        existing = db.query(EvaluationResult).filter(EvaluationResult.session_id == session.id).first()
        if existing:
            return existing.payload
    report = await build_report(db, session)
    measured = {
        "word_count": (report.get("metrics") or {}).get("word_count", {}).get("value") or 0,
        "audio_duration_seconds": (report.get("metrics") or {}).get("audio_duration_seconds", {}).get("value"),
        "wpm": (report.get("metrics") or {}).get("wpm", {}).get("value"),
    }
    save_report(db, session, report, measured, report.get("transcript") or "")
    return report


def _start(db: Session, user: User, body: SessionStartIn, *, kind: str, default_mode: str):
    fields = _validated_start(body, default_mode=default_mode)
    scenario = SCENARIOS.get(body.scenario_key or "")
    title = scenario["title"] if scenario else ("Live speaking" if fields["mode"] == "voice" else "New chat")
    conversation = create_conversation(
        db,
        user,
        title=title,
        type=kind,
        mode=fields["mode"],
        level=body.level,
        accent=body.accent,
        scenario_key=body.scenario_key,
        personality=body.personality,
        correction_mode=body.correction_mode,
        duration_minutes=body.duration_minutes,
    )
    session = start_session(db, user, conversation)
    return session, conversation


@router.post("/start")
def start(body: SessionStartIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    session, conversation = _start(db, user, body, kind="speaking" if not body.scenario_key else "roleplay", default_mode="voice")
    return {"session": session_payload(session, conversation), "conversation": conversation_summary(conversation)}


@router.get("/{session_id}")
def get_session(session_id: UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    session = owned_session(db, user.id, session_id)
    from app.models import Conversation

    conversation = db.query(Conversation).filter(Conversation.id == session.conversation_id).first()
    return {
        "session": session_payload(session, conversation),
        "conversation": conversation_summary(conversation),
        "messages": [message_payload(message) for message in list_messages(db, conversation.id)],
    }


@router.post("/end")
async def end(body: SessionEndIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return await finish_session(db, user, body.session_id)
