from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.speaking import finish_session
from app.database.session import get_db
from app.models import EvaluationResult, User
from app.schemas.requests import SessionEndIn
from app.services.deps import get_current_user
from app.services.repository import get_evaluation, list_sessions, session_payload

router = APIRouter()


@router.post("/analyze")
async def analyze(body: SessionEndIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return await finish_session(db, user, body.session_id)


@router.get("/history")
def evaluation_history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sessions = list_sessions(db, user.id)
    results = []
    for session in sessions:
        evaluation = db.query(EvaluationResult).filter(EvaluationResult.session_id == session.id).first()
        from app.models import Conversation

        conversation = db.query(Conversation).filter(Conversation.id == session.conversation_id).first()
        payload = evaluation.payload if evaluation else {}
        results.append(
            {
                "session": session_payload(session, conversation),
                "overall_score": evaluation.overall_score if evaluation else None,
                "overall_method": payload.get("overall_method"),
                "overall_note": payload.get("overall_note"),
                "scenario_title": payload.get("scenario_title") or (session_payload(session, conversation).get("scenario_title")),
            }
        )
    return results


@router.get("/{session_id}")
def get_one(session_id: UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    evaluation = get_evaluation(db, user.id, session_id)
    return evaluation.payload


@router.delete("/{session_id}")
def remove(session_id: UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from app.services.repository import delete_session, owned_session

    session = owned_session(db, user.id, session_id)
    delete_session(db, session)
    return {"deleted": True}
