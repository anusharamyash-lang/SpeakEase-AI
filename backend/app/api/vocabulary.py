from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.ai.errors import AIProviderError
from app.ai.prompts import WORD_SYSTEM
from app.ai.provider import parse_json_content, provider
from app.database.session import get_db
from app.models import User, VocabularyItem
from app.schemas.requests import LookupIn, VocabularyIn, VocabularyStatusIn
from app.services.deps import get_current_user
from app.services.repository import find_vocab, utcnow, vocab_payload

router = APIRouter()


async def dictionary_lookup(word: str) -> dict | None:
    url = f"https://api.dictionaryapi.dev/api/v2/entries/en/{word.strip().lower()}"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get(url)
    except httpx.HTTPError:
        return None
    if response.status_code != 200:
        return None
    payload = response.json()
    if not isinstance(payload, list) or not payload:
        return None
    entry = payload[0]
    meaning = ""
    part = ""
    example = ""
    synonyms: list[str] = []
    antonyms: list[str] = []
    for item in entry.get("meanings") or []:
        part = part or item.get("partOfSpeech") or ""
        synonyms = synonyms or list(item.get("synonyms") or [])[:5]
        antonyms = antonyms or list(item.get("antonyms") or [])[:5]
        definitions = item.get("definitions") or []
        if definitions and not meaning:
            meaning = definitions[0].get("definition") or ""
            example = definitions[0].get("example") or ""
    phonetics = entry.get("phonetic") or ""
    if not phonetics:
        for phonetic in entry.get("phonetics") or []:
            if phonetic.get("text"):
                phonetics = phonetic["text"]
                break
    return {
        "word": entry.get("word") or word,
        "meaning": meaning,
        "pronunciation": phonetics,
        "part_of_speech": part,
        "synonyms": synonyms,
        "antonyms": antonyms,
        "example": example,
        "source": "dictionary",
    }


@router.get("")
def list_words(q: str | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = db.query(VocabularyItem).filter(VocabularyItem.user_id == user.id)
    if q:
        query = query.filter(VocabularyItem.word.ilike(f"%{q.strip()}%"))
    rows = query.order_by(VocabularyItem.created_at.desc()).all()
    return [vocab_payload(row) for row in rows]


@router.post("/lookup")
async def lookup(body: LookupIn, user: User = Depends(get_current_user)):
    base = await dictionary_lookup(body.word)
    if provider.configured:
        try:
            raw = await provider.complete(
                [
                    {"role": "system", "content": WORD_SYSTEM},
                    {
                        "role": "user",
                        "content": (
                            f"Word: {body.word}. Level: {user.preferences.level}. "
                            f"Accent: {user.preferences.accent}."
                        ),
                    },
                ],
                temperature=0.3,
                json_mode=True,
                max_tokens=350,
            )
            enriched = parse_json_content(raw)
            merged = base or {"word": body.word.strip(), "source": "llm"}
            for key in ("meaning", "pronunciation", "part_of_speech", "example"):
                if enriched.get(key):
                    merged[key] = enriched[key]
            merged["synonyms"] = enriched.get("synonyms") or merged.get("synonyms") or []
            merged["antonyms"] = enriched.get("antonyms") or merged.get("antonyms") or []
            merged["syllables"] = enriched.get("syllables") or ""
            merged["stress"] = enriched.get("stress") or ""
            merged["source"] = "dictionary+llm" if base else "llm"
            return merged
        except (AIProviderError, Exception):
            if base:
                return base
            raise
    if not base:
        raise HTTPException(
            status_code=404,
            detail="No dictionary entry was found, and OPENAI_API_KEY is not set to generate one.",
        )
    return base


@router.post("")
def save_word(body: VocabularyIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    existing = find_vocab(db, user.id, body.word)
    if existing:
        existing.meaning = body.meaning or existing.meaning
        existing.pronunciation = body.pronunciation or existing.pronunciation
        existing.part_of_speech = body.part_of_speech or existing.part_of_speech
        existing.synonyms = body.synonyms or existing.synonyms
        existing.antonyms = body.antonyms or existing.antonyms
        existing.example = body.example or existing.example
        db.commit()
        db.refresh(existing)
        return vocab_payload(existing)
    if not (body.meaning or "").strip():
        raise HTTPException(status_code=400, detail="Add a meaning before saving this word.")
    item = VocabularyItem(
        user_id=user.id,
        word=body.word.strip(),
        meaning=body.meaning or "",
        pronunciation=body.pronunciation,
        part_of_speech=body.part_of_speech,
        synonyms=body.synonyms,
        antonyms=body.antonyms,
        example=body.example,
        status="learning",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return vocab_payload(item)


@router.patch("/{word_id}")
def update_status(
    word_id: UUID,
    body: VocabularyStatusIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if body.status not in {"learning", "learned"}:
        raise HTTPException(status_code=400, detail="Status must be learning or learned.")
    item = db.query(VocabularyItem).filter(VocabularyItem.id == word_id, VocabularyItem.user_id == user.id).first()
    if not item:
        raise HTTPException(status_code=404, detail="That word is not in your list.")
    item.status = body.status
    item.last_reviewed_at = utcnow()
    db.commit()
    return vocab_payload(item)


@router.delete("/{word_id}")
def remove_word(word_id: UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.query(VocabularyItem).filter(VocabularyItem.id == word_id, VocabularyItem.user_id == user.id).first()
    if not item:
        raise HTTPException(status_code=404, detail="That word is not in your list.")
    db.delete(item)
    db.commit()
    return {"deleted": True}
