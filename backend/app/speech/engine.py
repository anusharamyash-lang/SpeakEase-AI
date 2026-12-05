import base64
import html

import httpx

from app.ai.errors import AINotConfigured, AIProviderError
from app.ai.provider import provider
from app.core.config import settings

LEVEL_SPEED = {"beginner": 0.9, "intermediate": 1.0, "advanced": 1.0}

AZURE_VOICES = {
    ("british", "female"): ("en-GB", "en-GB-SoniaNeural"),
    ("british", "male"): ("en-GB", "en-GB-RyanNeural"),
    ("american", "female"): ("en-US", "en-US-JennyNeural"),
    ("american", "male"): ("en-US", "en-US-GuyNeural"),
}

OPENAI_VOICES = {"alloy", "ash", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer"}


def openai_speed(level: str) -> float:
    return LEVEL_SPEED.get(level, 1.0)


def azure_rate(level: str) -> str:
    return {"beginner": "0.86", "intermediate": "1.0", "advanced": "1.02"}.get(level, "1.0")


async def synthesize_speech(
    text: str,
    *,
    accent: str,
    level: str,
    voice_gender: str,
    openai_voice: str,
) -> tuple[bytes, str, str]:
    """Return audio bytes, mime type, and the engine that produced them."""
    spoken = " ".join(text.split())
    if not spoken:
        raise AIProviderError("There is no text to speak.")
    if settings.pronunciation_configured:
        audio = await _azure_tts(spoken, accent=accent, level=level, voice_gender=voice_gender)
        return audio, "audio/mpeg", "azure"
    voice = openai_voice if openai_voice in OPENAI_VOICES else "nova"
    audio = await provider.synthesize(spoken, voice=voice, speed=openai_speed(level))
    return audio, "audio/mpeg", "openai"


async def _azure_tts(text: str, *, accent: str, level: str, voice_gender: str) -> bytes:
    locale, voice = AZURE_VOICES.get((accent, voice_gender), AZURE_VOICES[("american", "female")])
    ssml = (
        f"<speak version='1.0' xml:lang='{locale}'>"
        f"<voice name='{voice}'>"
        f"<prosody rate='{azure_rate(level)}'>{html.escape(text)}</prosody>"
        "</voice></speak>"
    )
    url = f"https://{settings.azure_speech_region}.tts.speech.microsoft.com/cognitiveservices/v1"
    headers = {
        "Ocp-Apim-Subscription-Key": settings.azure_speech_key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-16khz-128kbitrate-mono-mp3",
        "User-Agent": "SpeakEaseAI",
    }
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(url, headers=headers, content=ssml.encode("utf-8"))
    except httpx.HTTPError as exc:
        raise AIProviderError("Azure speech synthesis could not be reached.") from exc
    if response.status_code >= 400:
        raise AIProviderError(f"Azure speech synthesis failed with status {response.status_code}.")
    return response.content


def tts_configuration_message() -> str | None:
    if settings.pronunciation_configured or provider.configured:
        return None
    return (
        "Text-to-speech is not configured. Add OPENAI_API_KEY, or add AZURE_SPEECH_KEY and "
        "AZURE_SPEECH_REGION for native British and American voices."
    )


async def assess_pronunciation(wav_bytes: bytes, *, reference_text: str, accent: str) -> dict:
    """Score speech with Azure Pronunciation Assessment. Never estimates a score locally."""
    if not settings.pronunciation_configured:
        raise AINotConfigured(
            "Audio pronunciation assessment needs AZURE_SPEECH_KEY and AZURE_SPEECH_REGION. "
            "SpeakEase will not invent a pronunciation score from the transcript."
        )
    locale = "en-GB" if accent == "british" else "en-US"
    config = {
        "ReferenceText": reference_text or "",
        "GradingSystem": "HundredMark",
        "Granularity": "Phoneme",
        "Dimension": "Comprehensive",
        "EnableMiscue": True,
        "EnableProsodyAssessment": True,
        "PhonemeAlphabet": "IPA",
    }
    header = base64.b64encode(json_dumps(config).encode("utf-8")).decode("ascii")
    url = (
        f"https://{settings.azure_speech_region}.stt.speech.microsoft.com"
        f"/speech/recognition/conversation/cognitiveservices/v1"
        f"?language={locale}&format=detailed"
    )
    headers = {
        "Ocp-Apim-Subscription-Key": settings.azure_speech_key,
        "Pronunciation-Assessment": header,
        "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
        "Accept": "application/json",
    }
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(url, headers=headers, content=wav_bytes)
    except httpx.HTTPError as exc:
        raise AIProviderError("Azure pronunciation assessment could not be reached.") from exc
    if response.status_code >= 400:
        raise AIProviderError(f"Azure pronunciation assessment failed with status {response.status_code}.")
    payload = response.json()
    return _normalize_azure(payload, scripted=bool(reference_text.strip()))


def json_dumps(value: dict) -> str:
    import json

    return json.dumps(value, separators=(",", ":"))


def _normalize_azure(payload: dict, *, scripted: bool) -> dict:
    nbest = payload.get("NBest") or []
    top = nbest[0] if nbest else {}
    assessment = top.get("PronunciationAssessment") or payload.get("PronunciationAssessment") or {}
    words = []
    for word in top.get("Words") or []:
        word_score = (word.get("PronunciationAssessment") or {}).get("AccuracyScore")
        error = (word.get("PronunciationAssessment") or {}).get("ErrorType") or "None"
        words.append(
            {
                "word": word.get("Word") or "",
                "accuracy": word_score,
                "error_type": error,
            }
        )
    accuracy = assessment.get("AccuracyScore")
    prosody = assessment.get("ProsodyScore")
    fluency = assessment.get("FluencyScore")
    completeness = assessment.get("CompletenessScore")
    pronunciation = assessment.get("PronScore", accuracy)
    return {
        "source": "azure",
        "scripted": scripted,
        "recognized_text": top.get("Display") or payload.get("DisplayText") or "",
        "pronunciation_score": pronunciation,
        "accuracy_score": accuracy,
        "fluency_score": fluency,
        "prosody_score": prosody,
        "completeness_score": completeness,
        "words": words,
        "note": (
            "These pronunciation numbers come from Azure Speech audio assessment"
            + (" against the target text." if scripted else " on this recording.")
        ),
    }
