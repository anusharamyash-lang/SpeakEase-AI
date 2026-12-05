import base64

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rate_limit import enforce_rate_limit
from app.database.session import get_db
from app.models import PronunciationAttempt, User
from app.schemas.requests import PracticeIn
from app.services.deps import get_current_user
from app.services.repository import attempts_for_word, difficult_words
from app.speech.engine import assess_pronunciation
from app.speech.lexicon import LEXICON, find_lexicon_word

router = APIRouter()


@router.get("/words")
def words(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    accent = user.preferences.accent
    catalogue = []
    for entry in LEXICON:
        catalogue.append(
            {
                **entry,
                "ipa": entry["ipa_british"] if accent == "british" else entry["ipa_american"],
                "origin": "practice_list",
            }
        )
    return {
        "accent": accent,
        "practice_list": catalogue,
        "difficult_words": difficult_words(db, user.id),
        "pronunciation_configured": settings.pronunciation_configured,
    }


@router.get("/attempts")
def attempts(word: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = attempts_for_word(db, user.id, word)
    return [
        {
            "id": str(row.id),
            "word": row.word,
            "accuracy": row.accuracy,
            "source": row.source,
            "detail": row.detail,
            "created_at": row.created_at.isoformat(),
        }
        for row in rows
    ]


@router.post("/practice")
async def practice(body: PracticeIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    enforce_rate_limit(f"pron:{user.id}", limit=20)
    try:
        audio = base64.b64decode(body.audio_base64, validate=True)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail="The recording could not be read.") from exc
    if len(audio) > 2_500_000:
        raise HTTPException(status_code=413, detail="That recording is too long.")
    word = body.word.strip()
    result = await assess_pronunciation(audio, reference_text=word, accent=user.preferences.accent)
    accuracy = result.get("accuracy_score")
    if accuracy is None:
        accuracy = result.get("pronunciation_score")
    attempt = PronunciationAttempt(
        user_id=user.id,
        word=word,
        accuracy=accuracy,
        source="azure",
        detail={
            "pronunciation_score": result.get("pronunciation_score"),
            "accuracy_score": result.get("accuracy_score"),
            "fluency_score": result.get("fluency_score"),
            "prosody_score": result.get("prosody_score"),
            "completeness_score": result.get("completeness_score"),
            "words": result.get("words") or [],
            "note": result.get("note"),
            "reference": find_lexicon_word(word),
        },
    )
    db.add(attempt)
    db.commit()
    return {
        "word": word,
        "accuracy": accuracy,
        "source": "azure",
        "result": result,
        "reference": find_lexicon_word(word),
    }
