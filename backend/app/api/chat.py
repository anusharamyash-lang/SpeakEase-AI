import json
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.ai.errors import AINotConfigured, AIProviderError
from app.ai.provider import provider
from app.core.rate_limit import enforce_rate_limit
from app.database.session import get_db
from app.models import User
from app.schemas.requests import ChatIn
from app.services.deps import get_current_user
from app.services.repository import (
    add_message,
    conversation_summary,
    create_conversation,
    delete_conversation,
    list_conversations,
    list_messages,
    message_payload,
    owned_conversation,
    touch_title,
)
from app.services.tutor import messages_for_model

router = APIRouter()


def _prepare(db: Session, user: User, body: ChatIn):
    enforce_rate_limit(f"chat:{user.id}", limit=40)
    if body.conversation_id:
        conversation = owned_conversation(db, user.id, body.conversation_id)
    else:
        conversation = create_conversation(db, user, type="chat", mode="text", title="New chat")
    add_message(db, conversation, "user", body.message.strip())
    touch_title(db, conversation, body.message)
    model_messages = messages_for_model(db, user, conversation, channel="text")
    return conversation, model_messages


@router.post("")
async def send_message(body: ChatIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    conversation, model_messages = _prepare(db, user, body)
    reply = await provider.complete(model_messages, temperature=0.8, max_tokens=700)
    message = add_message(db, conversation, "assistant", reply.strip())
    return {"conversation": conversation_summary(conversation), "message": message_payload(message)}


@router.post("/stream")
async def stream_message(body: ChatIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    conversation, model_messages = _prepare(db, user, body)

    async def events():
        parts: list[str] = []
        try:
            async for token in provider.stream_chat(model_messages, temperature=0.8, max_tokens=700):
                parts.append(token)
                yield f"data: {json.dumps({'token': token})}\n\n"
            reply = "".join(parts).strip()
            if not reply:
                raise AIProviderError("The model returned an empty reply.")
            message = add_message(db, conversation, "assistant", reply)
            yield f"data: {json.dumps({'done': True, 'conversation': conversation_summary(conversation), 'message': message_payload(message)})}\n\n"
        except (AINotConfigured, AIProviderError) as exc:
            yield f"data: {json.dumps({'error': str(exc)})}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream")


@router.get("/history")
def history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = list_conversations(db, user.id, kind="chat")
    return [conversation_summary(row) for row in rows]


@router.get("/{conversation_id}")
def get_conversation(conversation_id: UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    conversation = owned_conversation(db, user.id, conversation_id)
    return {
        "conversation": conversation_summary(conversation),
        "messages": [message_payload(message) for message in list_messages(db, conversation.id)],
    }


@router.delete("/{conversation_id}")
def remove_conversation(conversation_id: UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    conversation = owned_conversation(db, user.id, conversation_id)
    delete_conversation(db, conversation)
    return {"deleted": True}
