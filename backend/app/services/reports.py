"""Build a session report from audio measurements, Azure assessment, and an AI transcript review."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.ai.errors import AINotConfigured, AIProviderError
from app.ai.prompts import EVAL_SYSTEM
from app.ai.provider import parse_json_content, provider
from app.evaluation.metrics import measure_transcript
from app.evaluation.scoring import blend_fluency, clamp_score, overall_score, timing_fluency
from app.models import Conversation, Message, SpeakingSession
from app.services import repository as repo


def _skill(score, source: str, note: str) -> dict:
    return {"score": score, "source": source, "note": note}


def _user_turns(db: Session, conversation_id) -> list[Message]:
    return [message for message in repo.list_messages(db, conversation_id) if message.role == "user" and message.content.strip()]


async def build_report(db: Session, session: SpeakingSession) -> dict:
    conversation = db.query(Conversation).filter(Conversation.id == session.conversation_id).first()
    turns = _user_turns(db, session.conversation_id)
    transcript = "\n".join(turn.content.strip() for turn in turns)
    segments = []
    audio_seconds = 0.0
    pronunciation_scores = []
    pronunciation_words = []
    pronunciation_notes = []
    audio_turns = 0
    for turn in turns:
        meta = turn.meta or {}
        duration = meta.get("duration")
        if isinstance(duration, (int, float)) and duration > 0:
            audio_seconds += float(duration)
            audio_turns += 1
        for segment in meta.get("segments") or []:
            if isinstance(segment, dict):
                segments.append(segment)
        pronunciation = meta.get("pronunciation")
        if isinstance(pronunciation, dict) and pronunciation.get("pronunciation_score") is not None:
            pronunciation_scores.append(float(pronunciation["pronunciation_score"]))
            pronunciation_notes.append(pronunciation.get("note") or "")
            for word in pronunciation.get("words") or []:
                accuracy = word.get("accuracy")
                error_type = word.get("error_type") or "None"
                if accuracy is None:
                    continue
                if error_type not in ("None", "Omission") and float(accuracy) < 70:
                    pronunciation_words.append(
                        {
                            "word": word.get("word"),
                            "accuracy": float(accuracy),
                            "error_type": error_type,
                            "source": "azure",
                        }
                    )
                elif error_type == "Mispronunciation":
                    pronunciation_words.append(
                        {
                            "word": word.get("word"),
                            "accuracy": float(accuracy),
                            "error_type": error_type,
                            "source": "azure",
                        }
                    )

    if not transcript.strip():
        measured = measure_transcript("", audio_duration_seconds=None, segments=[], prior_texts=[])
        report = _empty_report(session, conversation, "Speak for at least one turn before a score can be created.")
        report["metrics"] = _metric_block(measured, grammar_count=None, mispronounced=[])
        return report

    prior = repo.prior_user_text(db, session.user_id, session.id)
    measured = measure_transcript(
        transcript,
        audio_duration_seconds=audio_seconds or None,
        segments=segments,
        prior_texts=prior,
    )
    ai_review = await _ai_review(transcript, session.level, bool(conversation and conversation.scenario_key))
    pronunciation_score = round(sum(pronunciation_scores) / len(pronunciation_scores), 1) if pronunciation_scores else None
    if pronunciation_score is None:
        pronunciation = _skill(
            None,
            "unavailable",
            "No audio pronunciation assessment was stored for this session. "
            "Configure Azure Speech to measure it. A transcript was not used as a substitute.",
        )
    else:
        pronunciation = _skill(
            pronunciation_score,
            "measured",
            "Average of Azure Speech pronunciation scores from the turns in this session.",
        )

    grammar_score = clamp_score(ai_review.get("grammar")) if ai_review else None
    vocabulary_score = clamp_score(ai_review.get("vocabulary")) if ai_review else None
    coherence_score = clamp_score(ai_review.get("coherence")) if ai_review else None
    ai_fluency = clamp_score(ai_review.get("fluency_transcript")) if ai_review else None
    timing = timing_fluency(measured.get("wpm"), measured.get("pause_ratio"), session.level) if audio_turns else None
    fluency_score, fluency_source = blend_fluency(timing, ai_fluency)
    fluency_note = {
        "measured": "Based on measured pace and pause time. It does not claim to judge vocal clarity.",
        "ai_assessment": "Based on an AI reading of false starts and idea flow in the transcript. The voice was not scored for fluency.",
        "hybrid": "Half measured pace and pauses, half an AI reading of the transcript. The two parts are kept separate below.",
        "unavailable": "Fluency could not be scored.",
    }[fluency_source]

    skills = {
        "pronunciation": pronunciation,
        "grammar": _skill(
            grammar_score,
            "ai_assessment" if grammar_score is not None else "unavailable",
            "AI review of the transcript. This is not a counted error total from a rule engine.",
        ),
        "fluency": _skill(fluency_score, fluency_source, fluency_note),
        "vocabulary": _skill(
            vocabulary_score,
            "ai_assessment" if vocabulary_score is not None else "unavailable",
            "AI review of word choice in the transcript.",
        ),
        "coherence": _skill(
            coherence_score,
            "ai_assessment" if coherence_score is not None else "unavailable",
            "AI review of how clearly the ideas fit together.",
        ),
    }
    overall = overall_score({key: value["score"] for key, value in skills.items()})
    corrections = []
    if ai_review:
        for item in (ai_review.get("grammar_mistakes") or [])[:5]:
            if not isinstance(item, dict):
                continue
            original = str(item.get("original") or "").strip()
            corrected = str(item.get("corrected") or "").strip()
            if original and corrected:
                corrections.append(
                    {
                        "original": original,
                        "corrected": corrected,
                        "explanation": str(item.get("explanation") or "").strip(),
                        "error_type": str(item.get("error_type") or "grammar").strip()[:80],
                        "source": "ai_assessment",
                    }
                )
    unique_words = []
    seen = set()
    for word in pronunciation_words:
        key = (word["word"] or "").lower()
        if not key or key in seen:
            continue
        seen.add(key)
        unique_words.append(word)
    recommendations = []
    if ai_review:
        for item in (ai_review.get("vocabulary_recommendations") or [])[:4]:
            if isinstance(item, dict) and item.get("word"):
                recommendations.append(
                    {
                        "word": str(item.get("word")),
                        "meaning": str(item.get("meaning") or ""),
                        "example": str(item.get("example") or ""),
                        "reason": str(item.get("reason") or ""),
                        "source": "ai_assessment",
                    }
                )
    started = session.started_at
    from datetime import datetime, timezone

    session_seconds = max(0, int((datetime.now(timezone.utc) - started).total_seconds()))
    scenario_title = None
    if conversation and conversation.scenario_key:
        from app.ai.prompts import SCENARIOS

        scenario_title = SCENARIOS.get(conversation.scenario_key, {}).get("title")
    return {
        "session_id": str(session.id),
        "conversation_id": str(session.conversation_id),
        "level": session.level,
        "accent": session.accent,
        "mode": session.mode,
        "scenario_key": session.scenario_key,
        "scenario_title": scenario_title,
        "title": conversation.title if conversation else "Speaking session",
        "overall_score": overall["score"],
        "overall_method": overall["method"],
        "overall_note": overall["note"],
        "weights": overall["weights"],
        "skills": skills,
        "fluency_detail": {
            "timing_score": timing,
            "timing_source": "measured" if timing is not None else "unavailable",
            "transcript_score": ai_fluency,
            "transcript_source": "ai_assessment" if ai_fluency is not None else "unavailable",
        },
        "metrics": _metric_block(measured, grammar_count=len(corrections) if ai_review else None, mispronounced=unique_words[:12]),
        "grammar_corrections": corrections,
        "pronunciation_feedback": unique_words[:12],
        "vocabulary_recommendations": recommendations,
        "strengths": _strings(ai_review.get("strengths") if ai_review else []),
        "weaknesses": _strings(ai_review.get("weaknesses") if ai_review else [])
        or (["The AI review was unavailable, so strengths and weaknesses were not invented."] if not ai_review else []),
        "suggestions": _strings(ai_review.get("suggestions") if ai_review else []),
        "next_exercise": (ai_review or {}).get("next_exercise") if ai_review else None,
        "assessment_status": "complete" if ai_review else "partial",
        "disclaimer": (
            "This report mixes measured audio timing, Azure pronunciation scores when they exist, "
            "and an AI review of the transcript. It is practice feedback, not a certified exam result."
        ),
        "session_seconds": session_seconds,
        "transcript": transcript,
    }


def _metric_block(measured: dict, grammar_count: int | None, mispronounced: list[dict]) -> dict:
    return {
        "wpm": {"value": measured.get("wpm"), "source": "measured" if measured.get("wpm") is not None else "unavailable", "note": measured.get("wpm_note")},
        "grammar_mistakes": {
            "value": grammar_count,
            "source": "ai_assessment" if grammar_count is not None else "unavailable",
            "note": "Count of issues the AI review chose to show. It is not an exhaustive measurement.",
        },
        "mispronounced_words": {
            "value": mispronounced,
            "source": "measured" if mispronounced else "unavailable",
            "note": "Words flagged by Azure audio assessment. An empty list can mean the service was not configured.",
        },
        "repeated_words": {"value": measured.get("repeated_words") or [], "source": "measured", "note": "Counted from the transcript, excluding common function words."},
        "filler_words": {"value": measured.get("filler_words") or [], "source": "measured", "note": "Filled pauses and a few discourse markers counted in the transcript. The word 'like' is not counted, because it is often a real word."},
        "pauses": {"value": measured.get("pauses"), "source": "measured" if measured.get("audio_duration_seconds") else "unavailable", "note": "Gaps of 0.7 seconds or more between speech-recognition segments."},
        "avg_sentence_length": {"value": measured.get("avg_sentence_length"), "source": "measured", "note": "Average words per sentence in the transcript."},
        "vocabulary_diversity": {"value": measured.get("vocabulary_diversity"), "source": "measured", "note": measured.get("vocabulary_diversity_note")},
        "new_words_encountered": {"value": measured.get("new_words_encountered") or [], "source": "measured", "note": measured.get("new_words_note")},
        "audio_duration_seconds": {"value": measured.get("audio_duration_seconds"), "source": "measured" if measured.get("audio_duration_seconds") is not None else "unavailable"},
        "word_count": {"value": measured.get("word_count") or 0, "source": "measured"},
    }


def _empty_report(session, conversation, reason: str) -> dict:
    blank = _skill(None, "unavailable", reason)
    overall = overall_score({key: None for key in ("pronunciation", "grammar", "fluency", "vocabulary", "coherence")})
    return {
        "session_id": str(session.id),
        "conversation_id": str(session.conversation_id),
        "level": session.level,
        "accent": session.accent,
        "mode": session.mode,
        "scenario_key": session.scenario_key,
        "scenario_title": None,
        "title": conversation.title if conversation else "Speaking session",
        "overall_score": None,
        "overall_method": overall["method"],
        "overall_note": reason,
        "weights": {},
        "skills": {key: blank for key in ("pronunciation", "grammar", "fluency", "vocabulary", "coherence")},
        "fluency_detail": {},
        "metrics": {},
        "grammar_corrections": [],
        "pronunciation_feedback": [],
        "vocabulary_recommendations": [],
        "strengths": [],
        "weaknesses": [reason],
        "suggestions": [],
        "next_exercise": None,
        "assessment_status": "insufficient",
        "disclaimer": "There was not enough learner speech to assess.",
        "session_seconds": 0,
        "transcript": "",
    }


async def _ai_review(transcript: str, level: str, roleplay: bool) -> dict | None:
    if not provider.configured:
        return None
    messages = [
        {"role": "system", "content": EVAL_SYSTEM},
        {
            "role": "user",
            "content": (
                f"Level: {level}. Role-play: {'yes' if roleplay else 'no'}.\n"
                f"Learner transcript:\n{transcript[:12000]}"
            ),
        },
    ]
    try:
        raw = await provider.complete(messages, temperature=0.2, json_mode=True, max_tokens=900)
        return parse_json_content(raw)
    except (AINotConfigured, AIProviderError):
        try:
            raw = await provider.complete(messages, temperature=0.2, json_mode=False, max_tokens=900)
            return parse_json_content(raw)
        except (AINotConfigured, AIProviderError):
            return None


def _strings(values) -> list[str]:
    if not isinstance(values, list):
        return []
    return [str(item).strip() for item in values if str(item).strip()][:4]
