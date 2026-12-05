from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.ai.provider import provider
from app.database.session import get_db
from app.models import User
from app.schemas.requests import SessionEndIn, SessionStartIn
from app.services.deps import get_current_user
from app.services.repository import add_message, conversation_summary, list_scenarios, scenario_payload, session_payload
from app.services.tutor import messages_for_model, opening_instruction
from app.api.speaking import _start, finish_session

router = APIRouter()


@router.get("/scenarios")
def scenarios(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return [scenario_payload(row) for row in list_scenarios(db)]


@router.post("/start")
async def start(body: SessionStartIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not body.scenario_key:
        from fastapi import HTTPException

        raise HTTPException(status_code=400, detail="Choose a role-play scenario.")
    body.mode = body.mode if body.mode in {"text", "voice"} else "text"
    session, conversation = _start(db, user, body, kind="roleplay", default_mode="text")
    opening = None
    if conversation.mode == "text":
        model_messages = messages_for_model(db, user, conversation, channel="text")
        model_messages.append({"role": "user", "content": opening_instruction(conversation)})
        reply = await provider.complete(model_messages, temperature=0.8, max_tokens=280)
        opening = add_message(db, conversation, "assistant", reply.strip())
    from app.services.repository import message_payload

    return {
        "session": session_payload(session, conversation),
        "conversation": conversation_summary(conversation),
        "opening": message_payload(opening) if opening else None,
    }


@router.post("/message")
async def roleplay_message(body: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from uuid import UUID

    from app.schemas.requests import ChatIn
    from app.api.chat import send_message

    conversation_id = body.get("conversation_id")
    message = body.get("message") or ""
    payload = ChatIn(conversation_id=UUID(str(conversation_id)), message=message)
    return await send_message(payload, user, db)


@router.post("/end")
async def end(body: SessionEndIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return await finish_session(db, user, body.session_id)
