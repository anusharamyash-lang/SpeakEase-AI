from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.ai.errors import AIProviderError
from app.ai.prompts import CHALLENGE_SYSTEM
from app.ai.provider import parse_json_content, provider
from app.database.session import get_db
from app.evaluation.scoring import clamp_score
from app.models import DailyExercise, User
from app.schemas.requests import ChallengeCompleteIn
from app.services.adaptive import focus_skill
from app.services.deps import get_current_user
from app.services.repository import activity_dates, current_streak, utcnow

router = APIRouter()

BANKS = {
    "grammar": {
        "title": "Grammar in a real answer",
        "instructions": "Answer out loud or in writing. Use the tense the prompt asks for, then keep the story going.",
        "tasks": {
            "beginner": [
                "Say three sentences about what you did yesterday. Use the past: went, ate, studied.",
                "Say what you do every morning. Use the present: I wake up, I eat, I leave.",
                "Correct this idea in your own words: 'Yesterday I go to class and I am tired.'",
            ],
            "intermediate": [
                "Tell a two-minute story about a goal you have had for a year. Use the present perfect at least twice.",
                "Explain a mistake you made on a project and what you did next.",
                "Answer: What would you do if your presentation started ten minutes late?",
            ],
            "advanced": [
                "Explain a complex decision using conditionals and a contrast marker such as whereas or although.",
                "Rewrite a vague update into a precise professional update, then say it aloud.",
                "Describe a trend and hedge your claim instead of overstating it.",
            ],
        },
    },
    "pronunciation": {
        "title": "Difficult-word repetition",
        "instructions": "Say each word on its own, then say the full sentence. Listen once more and repeat.",
        "tasks": {
            "beginner": [
                "Say: college, breakfast, family, weather, usually. Then put each word in a short sentence.",
                "Say this slowly, then at a natural speed: 'I usually have breakfast with my family.'",
                "Repeat: think, this, three. Keep the 'th' soft.",
            ],
            "intermediate": [
                "Practice: comfortable, colleague, schedule, determine, develop.",
                "Say: 'I asked my colleague to determine a comfortable schedule.'",
                "Record the sentence twice and notice which word still feels unstable.",
            ],
            "advanced": [
                "Practice: entrepreneur, advertisement, particularly, thorough, February.",
                "Say a four-sentence professional introduction that includes two of those words.",
                "Mark the stressed syllable before you speak, then keep that stress in the full sentence.",
            ],
        },
    },
    "vocabulary": {
        "title": "Use five new words",
        "instructions": "Learn the words, then say a sentence of your own for each one. Do not only repeat the example.",
        "tasks": {
            "beginner": [
                "Use these words in separate sentences: morning, class, friend, lunch, home.",
                "Describe your day with because at least twice.",
                "Name three foods you like and one you do not like.",
            ],
            "intermediate": [
                "Use these words in sentences: goal, improve, experience, challenge, opportunity.",
                "Explain a recent problem with the words although and instead.",
                "Give an opinion about technology and support it with one example.",
            ],
            "advanced": [
                "Use these words precisely, not as decoration: implication, trade-off, consistent, stakeholder, clarify.",
                "Summarize a project decision in four sentences with one cautious claim.",
                "Replace a vague phrase such as 'a lot of stuff' with exact language, then say the revision.",
            ],
        },
    },
    "fluency": {
        "title": "Keep speaking",
        "instructions": "Choose one prompt and speak without stopping to translate. Short pauses between ideas are fine.",
        "tasks": {
            "beginner": [
                "Talk for 45 seconds about your morning.",
                "Talk for 45 seconds about a person you like.",
                "Talk for 45 seconds about a meal you enjoy.",
            ],
            "intermediate": [
                "Speak for two minutes about a challenge you handled.",
                "Speak for two minutes about a place you would like to work.",
                "Give a one-minute opinion and one reason, then one example.",
            ],
            "advanced": [
                "Speak for two minutes on whether remote work helps junior employees.",
                "Give a one-minute briefing: status, risk, and next step.",
                "Take a position, mention the other side, and close with your recommendation.",
            ],
        },
    },
    "coherence": {
        "title": "Shape the answer",
        "instructions": "Use a beginning, a reason, and a result. Connect them with because, then, or however.",
        "tasks": {
            "beginner": [
                "Tell a short story: yesterday, one problem, then what you did.",
                "Explain why you like a hobby, then give one example.",
                "Describe your home and then your favourite room.",
            ],
            "intermediate": [
                "Answer a career question with a claim, a reason, and an example.",
                "Explain a project from goal to result in under one minute.",
                "Disagree with this idea politely: 'Students should never use notes in a presentation.'",
            ],
            "advanced": [
                "Structure a meeting update: context, issue, options, recommendation.",
                "Argue for and against a campus policy, then choose a side.",
                "Close a presentation in four sentences without adding a new topic.",
            ],
        },
    },
}


def exercise_payload(row: DailyExercise, streak: int) -> dict:
    return {
        "id": str(row.id),
        "date": row.exercise_date.isoformat(),
        "focus_skill": row.focus_skill,
        "title": row.title,
        "content": row.content,
        "status": row.status,
        "score": row.score,
        "score_source": row.score_source,
        "completed_at": row.completed_at.isoformat() if row.completed_at else None,
        "streak_days": streak,
    }


async def _generate(user: User, skill: str, reason: str) -> dict:
    level = user.preferences.level
    bank = BANKS.get(skill, BANKS["fluency"])
    fallback = {
        "title": bank["title"],
        "instructions": bank["instructions"],
        "tasks": [{"type": "speak", "prompt": prompt} for prompt in bank["tasks"].get(level, bank["tasks"]["intermediate"])],
        "source": "built_in",
        "source_note": (
            f"{reason} This set is a curated SpeakEase exercise because the language model is not configured. "
            "It is not presented as a model-written lesson."
        ),
        "focus_skill": skill,
    }
    if not provider.configured:
        return fallback
    try:
        raw = await provider.complete(
            [
                {"role": "system", "content": CHALLENGE_SYSTEM},
                {
                    "role": "user",
                    "content": (
                        f"Level: {level}. Accent: {user.preferences.accent}. Focus skill: {skill}. "
                        f"Reason this skill was chosen: {reason}"
                    ),
                },
            ],
            temperature=0.7,
            json_mode=True,
            max_tokens=500,
        )
        data = parse_json_content(raw)
        tasks = data.get("tasks") if isinstance(data.get("tasks"), list) else []
        clean_tasks = []
        for task in tasks[:5]:
            if isinstance(task, dict) and task.get("prompt"):
                clean_tasks.append({"type": "speak", "prompt": str(task["prompt"])})
        if not clean_tasks:
            return fallback
        return {
            "title": str(data.get("title") or bank["title"]),
            "instructions": str(data.get("instructions") or bank["instructions"]),
            "tasks": clean_tasks,
            "source": "llm",
            "source_note": f"{reason} The tasks were written by the configured language model.",
            "focus_skill": skill,
        }
    except AIProviderError:
        return fallback


@router.get("/today")
async def today(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    today_date = datetime.now(timezone.utc).date()
    row = (
        db.query(DailyExercise)
        .filter(DailyExercise.user_id == user.id, DailyExercise.exercise_date == today_date)
        .first()
    )
    streak = current_streak(activity_dates(db, user.id))
    if row:
        return exercise_payload(row, streak)
    skill, reason = focus_skill(db, user.id)
    content = await _generate(user, skill, reason)
    row = DailyExercise(
        user_id=user.id,
        exercise_date=today_date,
        focus_skill=skill,
        title=content["title"],
        content=content,
        status="pending",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return exercise_payload(row, current_streak(activity_dates(db, user.id)))


@router.get("/history")
def history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(DailyExercise)
        .filter(DailyExercise.user_id == user.id)
        .order_by(DailyExercise.exercise_date.desc())
        .limit(30)
        .all()
    )
    streak = current_streak(activity_dates(db, user.id))
    return [exercise_payload(row, streak) for row in rows]


@router.post("/complete")
async def complete(body: ChallengeCompleteIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = (
        db.query(DailyExercise)
        .filter(DailyExercise.id == body.exercise_id, DailyExercise.user_id == user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="That challenge was not found.")
    score = None
    source = "unavailable"
    feedback = None
    if provider.configured:
        try:
            raw = await provider.complete(
                [
                    {
                        "role": "system",
                        "content": (
                            "Score an English speaking practice answer from 0 to 100. "
                            "Return JSON: {\"score\": 0, \"feedback\": \"one or two sentences\"}. "
                            "This is an AI assessment of the text, not a measurement of pronunciation."
                        ),
                    },
                    {
                        "role": "user",
                        "content": (
                            f"Level: {user.preferences.level}. Focus: {row.focus_skill}.\n"
                            f"Task: {row.content}\nAnswer:\n{body.response_text}"
                        ),
                    },
                ],
                temperature=0.2,
                json_mode=True,
                max_tokens=220,
            )
            data = parse_json_content(raw)
            score = clamp_score(data.get("score"))
            feedback = data.get("feedback")
            source = "ai_assessment" if score is not None else "unavailable"
        except AIProviderError:
            score = None
            source = "unavailable"
            feedback = "The answer was saved, but the model could not score it."
    else:
        feedback = "The answer was saved. A score needs OPENAI_API_KEY, so none was invented."
    row.status = "completed"
    row.score = score
    row.score_source = source
    row.completed_at = utcnow()
    content = dict(row.content or {})
    content["response_text"] = body.response_text
    content["feedback"] = feedback
    row.content = content
    flag_modified(row, "content")
    db.commit()
    db.refresh(row)
    return exercise_payload(row, current_streak(activity_dates(db, user.id)))
