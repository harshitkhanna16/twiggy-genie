"""Streaming chat and persistent conversation history endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.agent.runner import stream_chat_turn
from app.db import SessionLocal, get_db
from app.models import Conversation, ConversationMessage, User
from app.schemas import (
    ChatRequest,
    ConversationDetailOut,
    ConversationMessageOut,
    ConversationSummaryOut,
)
from app.security import AuthenticatedPrincipal, get_current_principal, get_current_user
from app.services.guardrails import GuardrailViolationError

router = APIRouter(prefix="/api", tags=["chat"])


@router.post("/chat")
async def api_chat(
    payload: ChatRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    current_user: User = Depends(get_current_user),
) -> StreamingResponse:
    """Stream Genie AI turn over SSE (tool_call, token, cart_update, confirmation_required, done)."""

    async def event_stream():
        with SessionLocal() as db:
            user = db.get(User, current_user.id)
            async for chunk in stream_chat_turn(
                db,
                user,
                principal.raw_token,
                message=payload.message,
                conversation_id=payload.conversation_id,
                confirmation_id=payload.confirmation_id,
                action=payload.action,
            ):
                yield chunk

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/conversations", response_model=list[ConversationSummaryOut])
def api_list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ConversationSummaryOut]:
    convs = list(
        db.execute(
            select(Conversation)
            .where(Conversation.user_id == current_user.id)
            .order_by(Conversation.updated_at.desc())
            .limit(40)
        ).scalars()
    )
    out: list[ConversationSummaryOut] = []
    for c in convs:
        cnt = db.execute(
            select(func.count(ConversationMessage.id)).where(
                ConversationMessage.conversation_id == c.id
            )
        ).scalar_one()
        out.append(
            ConversationSummaryOut(
                id=c.id,
                title=c.title,
                updated_at=c.updated_at,
                message_count=cnt,
            )
        )
    return out


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailOut)
def api_get_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationDetailOut:
    conv = db.execute(
        select(Conversation).where(
            Conversation.id == conversation_id, Conversation.user_id == current_user.id
        )
    ).scalar_one_or_none()
    if not conv:
        raise GuardrailViolationError(
            "CONVERSATION_NOT_FOUND", "Conversation not found.", status_code=404
        )
    msgs = list(
        db.execute(
            select(ConversationMessage)
            .where(ConversationMessage.conversation_id == conv.id)
            .order_by(ConversationMessage.created_at.asc())
        ).scalars()
    )
    return ConversationDetailOut(
        id=conv.id,
        title=conv.title,
        state_json=dict(conv.state_json or {}),
        messages=[
            ConversationMessageOut(
                id=m.id,
                role=m.role,
                content=m.content,
                tool_trace=list(m.tool_trace or []),
                payload=dict(m.payload or {}),
                created_at=m.created_at,
            )
            for m in msgs
        ],
    )
