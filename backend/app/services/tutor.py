from sqlalchemy.orm import Session

from app.ai.prompts import build_system_prompt
from app.models import Conversation, User
from app.services.adaptive import learner_context
from app.services.repository import list_messages


def messages_for_model(db: Session, user: User, conversation: Conversation, *, channel: str) -> list[dict]:
    profile = user.profile
    system = build_system_prompt(
        level=conversation.level,
        accent=conversation.accent,
        personality=conversation.personality or "friendly",
        correction_mode=conversation.correction_mode,
        native_language=profile.native_language if profile else "English",
        scenario_key=conversation.scenario_key,
        channel=channel,
        learner_context=learner_context(db, user.id),
    )
    history = []
    for message in list_messages(db, conversation.id)[-16:]:
        if message.role in {"user", "assistant"} and message.content.strip():
            history.append({"role": message.role, "content": message.content})
    return [{"role": "system", "content": system}, *history]


def opening_instruction(conversation: Conversation) -> str:
    if conversation.scenario_key:
        return "Begin the role-play now with your first in-character line. Do not explain the activity."
    if conversation.level == "beginner":
        return "Greet the learner in simple English and ask one easy question to start a conversation."
    if conversation.level == "advanced":
        return "Open with a natural, specific question that invites an extended answer. Do not announce that you are a tutor."
    return "Open the conversation naturally and ask one question that invites a real answer."
