import asyncio
import base64
import contextlib

from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from app.ai.errors import AINotConfigured, AIProviderError
from app.ai.provider import provider
from app.core.security import decode_access_token
from app.database.session import SessionLocal
from app.models import Conversation, SpeakingSession, User
from app.services.reports import build_report
from app.services.repository import add_message, save_report
from app.services.tutor import messages_for_model, opening_instruction
from app.speech.audio_util import pcm16_to_wav, wav_duration_seconds
from app.speech.engine import assess_pronunciation, synthesize_speech

MAX_PCM_BYTES = 16000 * 2 * 22


async def speaking_socket(websocket: WebSocket) -> None:
    await websocket.accept()
    token = websocket.query_params.get("token")
    session_id = websocket.query_params.get("session_id")
    if not token or not session_id:
        await _send(websocket, {"type": "error", "message": "A signed-in speaking session is required."})
        await websocket.close(code=1008)
        return
    try:
        user_id = decode_access_token(token)
    except Exception:
        await _send(websocket, {"type": "error", "message": "Your session has expired. Please sign in again."})
        await websocket.close(code=1008)
        return

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        speaking = (
            db.query(SpeakingSession)
            .filter(SpeakingSession.id == session_id, SpeakingSession.user_id == user_id)
            .first()
        )
        if not user or not speaking:
            await _send(websocket, {"type": "error", "message": "That speaking session was not found."})
            await websocket.close(code=1008)
            return
        if not user.profile or not user.profile.recording_consent_at:
            await _send(
                websocket,
                {
                    "type": "error",
                    "code": "consent_required",
                    "message": "Confirm microphone consent before recording. Audio is processed in memory and is not stored.",
                },
            )
            await websocket.close(code=1008)
            return
        if speaking.status != "active":
            await _send(websocket, {"type": "error", "message": "This speaking session has already ended."})
            await websocket.close(code=1008)
            return
        conversation_id = speaking.conversation_id
        prefs = {
            "accent": speaking.accent,
            "level": speaking.level,
            "voice_gender": user.preferences.voice_gender,
            "openai_voice": user.preferences.openai_voice,
        }
    finally:
        db.close()

    state = {"generation": 1, "pcm": bytearray(), "task": None}
    await _send(websocket, {"type": "ready", "session_id": str(session_id)})
    state["task"] = asyncio.create_task(_greet(websocket, state, user_id, conversation_id, prefs))

    try:
        while True:
            message = await websocket.receive_json()
            kind = message.get("type")
            if kind == "audio_chunk":
                if speaking_is_closed(session_id):
                    continue
                try:
                    chunk = base64.b64decode(message.get("data") or "", validate=True)
                except Exception:
                    await _send(websocket, {"type": "error", "message": "An audio chunk could not be read."})
                    continue
                if len(state["pcm"]) + len(chunk) > MAX_PCM_BYTES:
                    state["pcm"].clear()
                    await _send(websocket, {"type": "error", "message": "That turn was too long. Try a shorter utterance."})
                    continue
                state["pcm"].extend(chunk)
            elif kind == "commit":
                if len(state["pcm"]) < 1600:
                    state["pcm"].clear()
                    await _send(websocket, {"type": "notice", "message": "I didn't catch enough audio. Try again."})
                    await _send(websocket, {"type": "state", "state": "listening"})
                    continue
                pcm = bytes(state["pcm"])
                state["pcm"].clear()
                gen = state["generation"]
                _cancel(state)
                state["task"] = asyncio.create_task(
                    _turn(websocket, state, gen, pcm, user_id, conversation_id, session_id, prefs)
                )
            elif kind == "interrupt":
                state["generation"] += 1
                state["pcm"].clear()
                _cancel(state)
                await _send(websocket, {"type": "state", "state": "listening", "gen": state["generation"]})
            elif kind == "end":
                state["generation"] += 1
                _cancel(state)
                report = await _finish(user_id, session_id)
                await _send(websocket, {"type": "report", "report": report})
                await websocket.close()
                return
    except WebSocketDisconnect:
        _cancel(state)
    except Exception as exc:  # noqa: BLE001
        _cancel(state)
        with contextlib.suppress(Exception):
            await _send(websocket, {"type": "error", "message": "The voice connection stopped.", "detail": str(exc)})


def _cancel(state: dict) -> None:
    task = state.get("task")
    if task and not task.done():
        task.cancel()


def speaking_is_closed(session_id) -> bool:
    db = SessionLocal()
    try:
        row = db.query(SpeakingSession.status).filter(SpeakingSession.id == session_id).first()
        return not row or row[0] != "active"
    finally:
        db.close()


async def _greet(websocket: WebSocket, state: dict, user_id, conversation_id, prefs: dict) -> None:
    gen = state["generation"]
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        conversation = db.query(Conversation).filter(Conversation.id == conversation_id).first()
        if not user or not conversation:
            return
        if any(message.role == "assistant" for message in conversation.messages):
            await _send(websocket, {"type": "state", "state": "listening"})
            return
        model_messages = messages_for_model(db, user, conversation, channel="voice")
        model_messages.append({"role": "user", "content": opening_instruction(conversation)})
    finally:
        db.close()
    try:
        if not provider.configured:
            raise AINotConfigured(
                "Add OPENAI_API_KEY to start a live conversation. The microphone can connect, but there is no model to answer."
            )
        await _send(websocket, {"type": "state", "state": "thinking"})
        reply = (await provider.complete(model_messages, temperature=0.8, max_tokens=180)).strip()
        if gen != state["generation"] or not reply:
            return
        db = SessionLocal()
        try:
            conversation = db.query(Conversation).filter(Conversation.id == conversation_id).first()
            add_message(db, conversation, "assistant", reply)
        finally:
            db.close()
        await _send(websocket, {"type": "transcript", "role": "assistant", "text": reply, "gen": gen})
        await _speak(websocket, reply, prefs, gen, state)
    except asyncio.CancelledError:
        return
    except (AINotConfigured, AIProviderError) as exc:
        await _send(websocket, {"type": "error", "message": str(exc)})


async def _turn(websocket, state, gen, pcm: bytes, user_id, conversation_id, session_id, prefs: dict) -> None:
    try:
        if gen != state["generation"]:
            return
        wav = pcm16_to_wav(pcm)
        duration = wav_duration_seconds(wav)
        await _send(websocket, {"type": "state", "state": "processing", "gen": gen})
        transcription_task = asyncio.create_task(provider.transcribe(wav))
        pronunciation_task = asyncio.create_task(_pronunciation(wav, prefs["accent"]))
        try:
            transcription = await transcription_task
        except (AINotConfigured, AIProviderError) as exc:
            pronunciation_task.cancel()
            await _send(websocket, {"type": "error", "message": str(exc)})
            return
        pronunciation = await pronunciation_task
        if gen != state["generation"]:
            return
        text = (transcription.get("text") or "").strip()
        if not text:
            await _send(websocket, {"type": "notice", "message": "I didn't catch that. Please try again."})
            await _send(websocket, {"type": "state", "state": "listening", "gen": gen})
            return
        segments = [
            {"start": segment.get("start"), "end": segment.get("end"), "text": segment.get("text")}
            for segment in (transcription.get("segments") or [])
            if isinstance(segment, dict)
        ]
        meta = {
            "duration": duration or transcription.get("duration"),
            "segments": segments[:40],
            "pronunciation": pronunciation,
        }
        db = SessionLocal()
        try:
            user = db.query(User).filter(User.id == user_id).first()
            conversation = db.query(Conversation).filter(Conversation.id == conversation_id, Conversation.user_id == user_id).first()
            if not conversation or not user:
                return
            add_message(db, conversation, "user", text, meta)
            from app.services.repository import touch_title

            touch_title(db, conversation, text)
            model_messages = messages_for_model(db, user, conversation, channel="voice")
        finally:
            db.close()
        await _send(websocket, {"type": "transcript", "role": "user", "text": text, "gen": gen})
        if gen != state["generation"]:
            return
        await _send(websocket, {"type": "state", "state": "thinking", "gen": gen})
        reply = (await provider.complete(model_messages, temperature=0.8, max_tokens=220)).strip()
        if gen != state["generation"] or not reply:
            return
        db = SessionLocal()
        try:
            conversation = db.query(Conversation).filter(Conversation.id == conversation_id).first()
            add_message(db, conversation, "assistant", reply)
        finally:
            db.close()
        await _send(websocket, {"type": "transcript", "role": "assistant", "text": reply, "gen": gen})
        await _speak(websocket, reply, prefs, gen, state)
    except asyncio.CancelledError:
        return
    except (AINotConfigured, AIProviderError) as exc:
        await _send(websocket, {"type": "error", "message": str(exc)})
    except Exception as exc:  # noqa: BLE001
        await _send(websocket, {"type": "error", "message": "That turn could not be completed.", "detail": str(exc)})


async def _pronunciation(wav: bytes, accent: str) -> dict:
    try:
        return await assess_pronunciation(wav, reference_text="", accent=accent)
    except AINotConfigured as exc:
        return {"source": "unavailable", "message": str(exc)}
    except AIProviderError as exc:
        return {"source": "error", "message": str(exc)}


async def _speak(websocket, text: str, prefs: dict, gen: int, state: dict) -> None:
    if gen != state["generation"]:
        return
    try:
        audio, mime, engine = await synthesize_speech(
            text,
            accent=prefs["accent"],
            level=prefs["level"],
            voice_gender=prefs["voice_gender"],
            openai_voice=prefs["openai_voice"],
        )
    except (AINotConfigured, AIProviderError) as exc:
        await _send(websocket, {"type": "error", "message": str(exc)})
        await _send(websocket, {"type": "state", "state": "listening", "gen": gen})
        return
    if gen != state["generation"]:
        return
    await _send(
        websocket,
        {
            "type": "audio",
            "mime": mime,
            "engine": engine,
            "data": base64.b64encode(audio).decode("ascii"),
            "gen": gen,
        },
    )


async def _finish(user_id, session_id) -> dict:
    db: Session = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        speaking = (
            db.query(SpeakingSession)
            .filter(SpeakingSession.id == session_id, SpeakingSession.user_id == user_id)
            .first()
        )
        if not user or not speaking:
            return {"overall_score": None, "overall_note": "Session not found."}
        from app.models import EvaluationResult

        if speaking.status == "completed":
            existing = db.query(EvaluationResult).filter(EvaluationResult.session_id == speaking.id).first()
            if existing:
                return existing.payload
        report = await build_report(db, speaking)
        measured = {
            "word_count": (report.get("metrics") or {}).get("word_count", {}).get("value") or 0,
            "audio_duration_seconds": (report.get("metrics") or {}).get("audio_duration_seconds", {}).get("value"),
        }
        save_report(db, speaking, report, measured, report.get("transcript") or "")
        return report
    finally:
        db.close()


async def _send(websocket: WebSocket, payload: dict) -> None:
    with contextlib.suppress(Exception):
        await websocket.send_json(payload)
