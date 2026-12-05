"""Adaptive notes built from stored scores, not from the chat window alone."""

from collections import Counter

from sqlalchemy.orm import Session

from app.evaluation.scoring import weakest_skill
from app.models import EvaluationResult, GrammarMistake, LearningProgress, SpeakingSession


def recent_progress(db: Session, user_id, limit: int = 8) -> list[LearningProgress]:
    return (
        db.query(LearningProgress)
        .filter(LearningProgress.user_id == user_id)
        .order_by(LearningProgress.recorded_at.desc())
        .limit(limit)
        .all()
    )


def skill_averages(rows: list[LearningProgress]) -> dict[str, float | None]:
    keys = ["pronunciation", "grammar", "fluency", "vocabulary", "coherence"]
    averages = {}
    for key in keys:
        values = [getattr(row, key) for row in rows if getattr(row, key) is not None]
        averages[key] = round(sum(values) / len(values), 1) if values else None
    return averages


def recurring_mistakes(db: Session, user_id, limit: int = 4) -> list[tuple[str, int]]:
    rows = (
        db.query(GrammarMistake.error_type)
        .join(EvaluationResult, GrammarMistake.evaluation_id == EvaluationResult.id)
        .join(SpeakingSession, EvaluationResult.session_id == SpeakingSession.id)
        .filter(SpeakingSession.user_id == user_id)
        .all()
    )
    counts = Counter(row[0] for row in rows if row[0])
    return counts.most_common(limit)


def learner_context(db: Session, user_id) -> str:
    rows = recent_progress(db, user_id, limit=5)
    scored = [row for row in rows if row.overall is not None]
    if not scored:
        return "No scored sessions are stored yet. Use the conversation to learn what the learner can do."
    averages = skill_averages(scored)
    weakest = weakest_skill(averages)
    lines = ["Recent stored performance (do not read these numbers aloud unless the learner asks):"]
    for key, value in averages.items():
        shown = "not measured" if value is None else f"{value}/100"
        lines.append(f"- {key}: {shown}")
    if weakest:
        lines.append(
            f"The weakest stored skill is {weakest}. Prefer practice that exercises it, "
            "while staying inside a natural conversation."
        )
    mistakes = recurring_mistakes(db, user_id)
    if mistakes:
        joined = ", ".join(f"{name} ({count})" for name, count in mistakes)
        lines.append(f"Recurring grammar tags from earlier reports: {joined}.")
    lines.append("Do not claim the learner improved unless a later stored score is actually higher.")
    return "\n".join(lines)


def focus_skill(db: Session, user_id) -> tuple[str, str]:
    rows = [row for row in recent_progress(db, user_id, limit=5) if row.overall is not None]
    weakest = weakest_skill(skill_averages(rows)) if rows else None
    if weakest:
        return weakest, f"Chosen from the lowest average among the last {len(rows)} scored sessions."
    return "fluency", "No scored sessions yet, so the starter focus is fluency rather than a measured weakness."
