from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.evaluation.scoring import estimate_cefr, recommend_next_level
from app.models import Conversation, User, VocabularyItem
from app.services.adaptive import focus_skill, recurring_mistakes, skill_averages
from app.services.deps import get_current_user
from app.services.repository import activity_dates, current_streak, progress_rows

router = APIRouter()


def _average(values: list[float]) -> float | None:
    if not values:
        return None
    return round(sum(values) / len(values), 1)


def _window(rows, start: datetime, end: datetime) -> float | None:
    values = [row.overall for row in rows if row.overall is not None and start <= row.recorded_at < end]
    return _average(values)


def _change(current: float | None, previous: float | None, label: str) -> dict:
    if current is None or previous is None:
        return {
            "label": label,
            "current": current,
            "previous": previous,
            "delta": None,
            "note": f"Not enough scored sessions in both {label.lower()} periods to measure a change.",
        }
    return {
        "label": label,
        "current": current,
        "previous": previous,
        "delta": round(current - previous, 1),
        "note": "Change in average overall score between the two periods. A positive number means the later period scored higher.",
    }


@router.get("/overview")
def overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = progress_rows(db, user.id)
    scored = [row for row in rows if row.overall is not None]
    recent = scored[-8:]
    averages = skill_averages(recent)
    now = datetime.now(timezone.utc)
    speaking_seconds = round(sum(row.speaking_seconds or 0 for row in rows), 1)
    conversations = db.query(Conversation).filter(Conversation.user_id == user.id).count()
    learned = (
        db.query(VocabularyItem)
        .filter(VocabularyItem.user_id == user.id, VocabularyItem.status == "learned")
        .count()
    )
    saved = db.query(VocabularyItem).filter(VocabularyItem.user_id == user.id).count()
    streak = current_streak(activity_dates(db, user.id))
    evidence = [
        {
            "level": row.level,
            "overall": row.overall,
            "pronunciation": row.pronunciation,
            "grammar": row.grammar,
            "fluency": row.fluency,
            "vocabulary": row.vocabulary,
            "coherence": row.coherence,
        }
        for row in recent
    ]
    focus, focus_reason = focus_skill(db, user.id)
    return {
        "level": user.preferences.level,
        "accent": user.preferences.accent,
        "overall_speaking_score": _average([row.overall for row in recent]),
        "overall_note": "Average of your latest scored sessions, up to eight. Sessions without a score are not treated as zero.",
        "speaking_seconds": speaking_seconds,
        "speaking_time_note": "Sum of measured microphone audio across sessions. Text-only practice is not added to this total.",
        "conversations": conversations,
        "scored_sessions": len(scored),
        "streak_days": streak,
        "streak_note": "Consecutive days with a completed challenge or a completed speaking session.",
        "averages": averages,
        "vocabulary_learned": learned,
        "vocabulary_saved": saved,
        "weekly": _change(_window(rows, now - timedelta(days=7), now), _window(rows, now - timedelta(days=14), now - timedelta(days=7)), "Weekly"),
        "monthly": _change(_window(rows, now - timedelta(days=30), now), _window(rows, now - timedelta(days=60), now - timedelta(days=30)), "Monthly"),
        "cefr": estimate_cefr([row.overall for row in recent]),
        "level_recommendation": recommend_next_level(user.preferences.level, evidence),
        "focus_skill": focus,
        "focus_reason": focus_reason,
        "recurring_mistakes": [{"error_type": name, "count": count} for name, count in recurring_mistakes(db, user.id)],
        "history": [
            {
                "recorded_at": row.recorded_at.isoformat(),
                "level": row.level,
                "overall": row.overall,
                "pronunciation": row.pronunciation,
                "grammar": row.grammar,
                "fluency": row.fluency,
                "vocabulary": row.vocabulary,
                "coherence": row.coherence,
                "speaking_seconds": row.speaking_seconds,
            }
            for row in rows
        ],
    }


@router.get("/history")
def history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return overview(user, db)["history"]


@router.get("/recommendations")
def recommendations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = overview(user, db)
    focus = data["focus_skill"]
    actions = {
        "pronunciation": "Repeat the words in Pronunciation practice, then use each one in a full sentence out loud.",
        "grammar": "Answer three questions in the past tense and the present perfect, then compare the forms.",
        "fluency": "Speak for two minutes on one topic without stopping to translate. Pause only at the end of an idea.",
        "vocabulary": "Learn five topic words and say a sentence for each before the next conversation.",
        "coherence": "Tell a short story with a beginning, a problem, and a result, using connectors such as because, then, and however.",
    }
    return {
        "focus_skill": focus,
        "focus_reason": data["focus_reason"],
        "next_activity": actions.get(focus, actions["fluency"]),
        "level_recommendation": data["level_recommendation"],
        "cefr": data["cefr"],
        "recurring_mistakes": data["recurring_mistakes"],
    }
