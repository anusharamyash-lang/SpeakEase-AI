import json
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.ai.prompts import SCENARIOS
from app.models import (
    Conversation,
    DailyExercise,
    EvaluationResult,
    GrammarMistake,
    LearningProgress,
    Message,
    PronunciationAttempt,
    PronunciationResult,
    RoleplayScenario,
    SpeakingSession,
    SpeakingTranscript,
    User,
    UserPreference,
    UserProfile,
    VocabularyItem,
)


def utcnow():
    return datetime.now(timezone.utc)


def preference_payload(pref: UserPreference) -> dict:
    return {
        "level": pref.level,
        "accent": pref.accent,
        "openai_voice": pref.openai_voice,
        "voice_gender": pref.voice_gender,
        "correction_mode": pref.correction_mode,
        "theme": pref.theme,
        "default_personality": pref.default_personality,
        "captions": pref.captions,
    }


def user_payload(user: User) -> dict:
    profile = user.profile
    return {
        "id": str(user.id),
        "email": user.email,
        "full_name": profile.full_name if profile else "",
        "native_language": profile.native_language if profile else "English",
        "recording_consent": bool(profile and profile.recording_consent_at),
        "preferences": preference_payload(user.preferences),
    }


def owned_conversation(db: Session, user_id, conversation_id) -> Conversation:
    from fastapi import HTTPException

    conversation = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == user_id)
        .first()
    )
    if not conversation:
        raise HTTPException(status_code=404, detail="That conversation was not found.")
    return conversation


def owned_session(db: Session, user_id, session_id) -> SpeakingSession:
    from fastapi import HTTPException

    session = (
        db.query(SpeakingSession)
        .filter(SpeakingSession.id == session_id, SpeakingSession.user_id == user_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="That speaking session was not found.")
    return session


def create_user(db: Session, *, email: str, password_hash: str, full_name: str) -> User:
    user = User(email=email.lower().strip(), password_hash=password_hash)
    user.profile = UserProfile(full_name=full_name.strip(), native_language="English")
    user.preferences = UserPreference()
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.query(User).filter(func.lower(User.email) == email.lower().strip()).first()


def seed_scenarios(db: Session) -> None:
    existing = {row.key for row in db.query(RoleplayScenario.key).all()}
    for index, (key, item) in enumerate(SCENARIOS.items(), start=1):
        if key in existing:
            continue
        db.add(
            RoleplayScenario(
                key=key,
                title=item["title"],
                description=item["description"],
                ai_role=item["ai_role"],
                practices=item["practices"],
                evaluation_focus=item["evaluation_focus"],
                sort_order=index,
            )
        )
    db.commit()


def list_scenarios(db: Session) -> list[RoleplayScenario]:
    return db.query(RoleplayScenario).order_by(RoleplayScenario.sort_order).all()


def scenario_payload(row: RoleplayScenario) -> dict:
    return {
        "key": row.key,
        "title": row.title,
        "description": row.description,
        "ai_role": row.ai_role,
        "practices": row.practices or [],
        "evaluation_focus": row.evaluation_focus or [],
    }


def create_conversation(db: Session, user: User, **fields) -> Conversation:
    prefs = user.preferences
    conversation = Conversation(
        user_id=user.id,
        title=fields.get("title") or "New chat",
        type=fields.get("type") or "chat",
        level=fields.get("level") or prefs.level,
        accent=fields.get("accent") or prefs.accent,
        scenario_key=fields.get("scenario_key"),
        personality=fields.get("personality") or prefs.default_personality,
        correction_mode=fields.get("correction_mode") or prefs.correction_mode,
        mode=fields.get("mode") or "text",
        duration_minutes=fields.get("duration_minutes"),
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


def touch_title(db: Session, conversation: Conversation, text: str) -> None:
    if conversation.title == "New chat":
        cleaned = " ".join(text.split())
        conversation.title = cleaned[:72] + ("…" if len(cleaned) > 72 else "")
        conversation.updated_at = utcnow()
        db.commit()


def add_message(db: Session, conversation: Conversation, role: str, content: str, meta: dict | None = None) -> Message:
    message = Message(conversation_id=conversation.id, role=role, content=content, meta=meta)
    conversation.updated_at = utcnow()
    db.add(message)
    db.commit()
    db.refresh(message)
    return message


def list_messages(db: Session, conversation_id) -> list[Message]:
    return (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
        .all()
    )


def message_payload(message: Message) -> dict:
    return {
        "id": str(message.id),
        "role": message.role,
        "content": message.content,
        "meta": message.meta,
        "created_at": message.created_at.isoformat(),
    }


def conversation_summary(conversation: Conversation) -> dict:
    return {
        "id": str(conversation.id),
        "title": conversation.title,
        "type": conversation.type,
        "level": conversation.level,
        "accent": conversation.accent,
        "scenario_key": conversation.scenario_key,
        "personality": conversation.personality,
        "correction_mode": conversation.correction_mode,
        "mode": conversation.mode,
        "duration_minutes": conversation.duration_minutes,
        "created_at": conversation.created_at.isoformat(),
        "updated_at": conversation.updated_at.isoformat(),
    }


def list_conversations(db: Session, user_id, kind: str | None = None) -> list[Conversation]:
    query = db.query(Conversation).filter(Conversation.user_id == user_id)
    if kind:
        query = query.filter(Conversation.type == kind)
    return query.order_by(Conversation.updated_at.desc()).all()


def delete_conversation(db: Session, conversation: Conversation) -> None:
    sessions = db.query(SpeakingSession).filter(SpeakingSession.conversation_id == conversation.id).all()
    for session in sessions:
        delete_session_records(db, session)
    db.delete(conversation)
    db.commit()


def start_session(db: Session, user: User, conversation: Conversation) -> SpeakingSession:
    session = SpeakingSession(
        user_id=user.id,
        conversation_id=conversation.id,
        level=conversation.level,
        accent=conversation.accent,
        scenario_key=conversation.scenario_key,
        mode=conversation.mode,
        status="active",
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def session_payload(session: SpeakingSession, conversation: Conversation | None = None) -> dict:
    scenario = SCENARIOS.get(session.scenario_key or "", {})
    return {
        "id": str(session.id),
        "conversation_id": str(session.conversation_id),
        "status": session.status,
        "started_at": session.started_at.isoformat(),
        "ended_at": session.ended_at.isoformat() if session.ended_at else None,
        "duration_seconds": session.duration_seconds,
        "level": session.level,
        "accent": session.accent,
        "scenario_key": session.scenario_key,
        "scenario_title": scenario.get("title"),
        "mode": session.mode,
        "title": conversation.title if conversation else scenario.get("title") or "Speaking session",
    }


def delete_session_records(db: Session, session: SpeakingSession) -> None:
    evaluation = db.query(EvaluationResult).filter(EvaluationResult.session_id == session.id).first()
    if evaluation:
        db.query(GrammarMistake).filter(GrammarMistake.evaluation_id == evaluation.id).delete()
        db.query(PronunciationResult).filter(PronunciationResult.evaluation_id == evaluation.id).delete()
        db.delete(evaluation)
    db.query(SpeakingTranscript).filter(SpeakingTranscript.session_id == session.id).delete()
    db.query(LearningProgress).filter(LearningProgress.session_id == session.id).delete()
    db.delete(session)


def delete_session(db: Session, session: SpeakingSession) -> None:
    conversation_id = session.conversation_id
    delete_session_records(db, session)
    conversation = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if conversation and conversation.type != "chat":
        db.query(Message).filter(Message.conversation_id == conversation.id).delete()
        db.delete(conversation)
    db.commit()


def list_sessions(db: Session, user_id) -> list[SpeakingSession]:
    return (
        db.query(SpeakingSession)
        .filter(SpeakingSession.user_id == user_id, SpeakingSession.status == "completed")
        .order_by(SpeakingSession.started_at.desc())
        .all()
    )


def prior_user_text(db: Session, user_id, exclude_session_id) -> list[str]:
    rows = (
        db.query(SpeakingTranscript.full_text)
        .join(SpeakingSession, SpeakingTranscript.session_id == SpeakingSession.id)
        .filter(SpeakingSession.user_id == user_id, SpeakingSession.id != exclude_session_id)
        .all()
    )
    return [row[0] for row in rows if row[0]]


def save_report(db: Session, session: SpeakingSession, report: dict, measured: dict, transcript: str) -> EvaluationResult:
    existing = db.query(EvaluationResult).filter(EvaluationResult.session_id == session.id).first()
    if existing:
        return existing
    ended = utcnow()
    session.status = "completed"
    session.ended_at = ended
    session.duration_seconds = report.get("session_seconds")
    db.add(
        SpeakingTranscript(
            session_id=session.id,
            full_text=transcript,
            word_count=measured.get("word_count") or 0,
            audio_duration_seconds=measured.get("audio_duration_seconds"),
            measured=measured,
        )
    )
    skills = report["skills"]
    evaluation = EvaluationResult(
        session_id=session.id,
        overall_score=report["overall_score"],
        pronunciation=skills["pronunciation"]["score"],
        grammar=skills["grammar"]["score"],
        fluency=skills["fluency"]["score"],
        vocabulary=skills["vocabulary"]["score"],
        coherence=skills["coherence"]["score"],
        payload=report,
    )
    db.add(evaluation)
    db.flush()
    for mistake in report.get("grammar_corrections") or []:
        db.add(
            GrammarMistake(
                evaluation_id=evaluation.id,
                original=mistake.get("original") or "",
                corrected=mistake.get("corrected") or "",
                explanation=mistake.get("explanation") or "",
                error_type=mistake.get("error_type") or "grammar",
            )
        )
    for word in report.get("pronunciation_feedback") or []:
        db.add(
            PronunciationResult(
                evaluation_id=evaluation.id,
                user_id=session.user_id,
                word=word.get("word") or "",
                accuracy=word.get("accuracy"),
                error_type=word.get("error_type"),
                detail=word,
                source=word.get("source") or "azure",
            )
        )
    db.add(
        LearningProgress(
            user_id=session.user_id,
            session_id=session.id,
            level=session.level,
            overall=report["overall_score"],
            pronunciation=skills["pronunciation"]["score"],
            grammar=skills["grammar"]["score"],
            fluency=skills["fluency"]["score"],
            vocabulary=skills["vocabulary"]["score"],
            coherence=skills["coherence"]["score"],
            speaking_seconds=measured.get("audio_duration_seconds") or 0,
        )
    )
    db.commit()
    db.refresh(evaluation)
    return evaluation


def get_evaluation(db: Session, user_id, session_id) -> EvaluationResult:
    from fastapi import HTTPException

    evaluation = (
        db.query(EvaluationResult)
        .join(SpeakingSession, EvaluationResult.session_id == SpeakingSession.id)
        .filter(EvaluationResult.session_id == session_id, SpeakingSession.user_id == user_id)
        .first()
    )
    if not evaluation:
        raise HTTPException(status_code=404, detail="No evaluation is stored for that session.")
    return evaluation


def vocab_payload(item: VocabularyItem) -> dict:
    return {
        "id": str(item.id),
        "word": item.word,
        "meaning": item.meaning,
        "pronunciation": item.pronunciation,
        "part_of_speech": item.part_of_speech,
        "synonyms": item.synonyms or [],
        "antonyms": item.antonyms or [],
        "example": item.example,
        "status": item.status,
        "created_at": item.created_at.isoformat(),
        "last_reviewed_at": item.last_reviewed_at.isoformat() if item.last_reviewed_at else None,
    }


def find_vocab(db: Session, user_id, word: str) -> VocabularyItem | None:
    return (
        db.query(VocabularyItem)
        .filter(VocabularyItem.user_id == user_id, func.lower(VocabularyItem.word) == word.lower().strip())
        .first()
    )


def activity_dates(db: Session, user_id) -> set[date]:
    dates = set()
    exercises = (
        db.query(DailyExercise.exercise_date)
        .filter(DailyExercise.user_id == user_id, DailyExercise.status == "completed")
        .all()
    )
    dates.update(row[0] for row in exercises)
    sessions = (
        db.query(SpeakingSession.ended_at)
        .filter(SpeakingSession.user_id == user_id, SpeakingSession.status == "completed")
        .all()
    )
    for row in sessions:
        if row[0]:
            dates.add(row[0].date())
    return dates


def current_streak(dates: set[date], today: date | None = None) -> int:
    if not dates:
        return 0
    cursor = today or datetime.now(timezone.utc).date()
    if cursor not in dates:
        cursor = cursor - timedelta(days=1)
        if cursor not in dates:
            return 0
    streak = 0
    while cursor in dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def difficult_words(db: Session, user_id) -> list[dict]:
    rows = (
        db.query(PronunciationResult)
        .filter(PronunciationResult.user_id == user_id, PronunciationResult.accuracy.isnot(None))
        .order_by(PronunciationResult.created_at.desc())
        .limit(200)
        .all()
    )
    best: dict[str, PronunciationResult] = {}
    for row in rows:
        key = row.word.lower()
        if key not in best or (row.accuracy or 0) < (best[key].accuracy or 0):
            best[key] = row
    weak = [row for row in best.values() if (row.accuracy or 100) < 75]
    weak.sort(key=lambda row: row.accuracy or 0)
    return [
        {
            "word": row.word,
            "accuracy": row.accuracy,
            "error_type": row.error_type,
            "source": row.source,
        }
        for row in weak[:20]
    ]


def attempts_for_word(db: Session, user_id, word: str) -> list[PronunciationAttempt]:
    return (
        db.query(PronunciationAttempt)
        .filter(PronunciationAttempt.user_id == user_id, func.lower(PronunciationAttempt.word) == word.lower())
        .order_by(PronunciationAttempt.created_at.asc())
        .all()
    )


def progress_rows(db: Session, user_id) -> list[LearningProgress]:
    return (
        db.query(LearningProgress)
        .filter(LearningProgress.user_id == user_id)
        .order_by(LearningProgress.recorded_at.asc())
        .all()
    )


def json_safe(value):
    return json.loads(json.dumps(value, default=str))
