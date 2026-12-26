"""Conversation persistence and SSE event streaming runner for Twiggy Genie."""

from __future__ import annotations

import json
import uuid
from collections.abc import AsyncIterator

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agent.llm_agent import run_llm_agent
from app.agent.state import AgentTurnState
from app.models import Conversation, ConversationMessage, User
from app.services.auth_service import get_user_profile_record
from app.services.cart_service import build_cart_out
from app.services.guardrails import GuardrailViolationError


def get_or_create_conversation(
    db: Session, user_id: str, conversation_id: str | None, first_message: str
) -> Conversation:
    if conversation_id:
        conv = db.execute(
            select(Conversation).where(
                Conversation.id == conversation_id, Conversation.user_id == user_id
            )
        ).scalar_one_or_none()
        if not conv:
            raise GuardrailViolationError(
                "CONVERSATION_NOT_FOUND",
                "Conversation not found.",
                status_code=404,
            )
        return conv

    title = first_message.strip()[:56] + ("..." if len(first_message.strip()) > 56 else "")
    conv = Conversation(
        id=f"conv_{uuid.uuid4().hex[:14]}",
        user_id=user_id,
        title=title or "New Order Chat",
        state_json={},
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return conv


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


async def stream_chat_turn(
    db: Session,
    user: User,
    user_token: str,
    *,
    message: str,
    conversation_id: str | None = None,
    confirmation_id: str | None = None,
    action: str = "message",
) -> AsyncIterator[str]:
    conv = get_or_create_conversation(db, user.id, conversation_id, message)
    profile = get_user_profile_record(db, user.id)
    state = AgentTurnState.from_dict(conv.state_json)

    # Load recent conversation history for LLM context.
    prior_msgs = list(
        db.execute(
            select(ConversationMessage)
            .where(ConversationMessage.conversation_id == conv.id)
            .order_by(ConversationMessage.created_at.asc())
        ).scalars()
    )
    history = [{"role": m.role, "content": m.content} for m in prior_msgs[-10:]]

    # Persist user turn.
    user_msg = ConversationMessage(
        id=f"msg_{uuid.uuid4().hex[:14]}",
        conversation_id=conv.id,
        role="user",
        content=message,
        tool_trace=[],
        payload={},
    )
    db.add(user_msg)
    db.commit()

    yield _sse("meta", {"conversation_id": conv.id, "title": conv.title})

    result = await run_llm_agent(
        db,
        user.id,
        user_token,
        profile,
        history,
        message,
        state,
        action=action,
        explicit_confirmation_id=confirmation_id,
    )

    # Stream tool trace items clearly so the frontend renders live execution steps.
    for step in result.tool_trace:
        yield _sse("tool_call", step)

    # Stream final assistant response in clean chunks.
    chunk_size = 64
    text = result.reply
    for i in range(0, len(text), chunk_size):
        yield _sse("token", {"delta": text[i : i + chunk_size]})

    # Emit live cart snapshot & structured payload.
    live_cart = build_cart_out(db, user.id).model_dump(mode="json")
    yield _sse("cart_update", live_cart)

    if result.payload:
        yield _sse("payload", result.payload)

    if result.awaiting_confirmation and result.state.pending_confirmation_id:
        yield _sse(
            "confirmation_required",
            {
                "confirmation_id": result.state.pending_confirmation_id,
                "high_value_reconfirmation": result.awaiting_high_value_reconfirmation,
                "preview": result.payload.get("preview"),
            },
        )

    if result.order_placed_id and result.payload.get("order"):
        yield _sse("order_placed", result.payload["order"])

    # Persist updated conversation state and assistant message.
    conv.state_json = result.state.to_dict()
    assistant_msg = ConversationMessage(
        id=f"msg_{uuid.uuid4().hex[:14]}",
        conversation_id=conv.id,
        role="assistant",
        content=result.reply,
        tool_trace=result.tool_trace,
        payload={
            **result.payload,
            "awaiting_confirmation": result.awaiting_confirmation,
            "awaiting_high_value_reconfirmation": result.awaiting_high_value_reconfirmation,
            "confirmation_id": result.state.pending_confirmation_id,
            "llm_mode": result.llm_mode,
            "ignored_injection": result.ignored_injection,
        },
    )
    db.add(assistant_msg)
    db.commit()

    yield _sse(
        "done",
        {
            "conversation_id": conv.id,
            "message_id": assistant_msg.id,
            "llm_mode": result.llm_mode,
            "estimated_cost_usd": result.estimated_cost_usd,
            "awaiting_confirmation": result.awaiting_confirmation,
            "awaiting_high_value_reconfirmation": result.awaiting_high_value_reconfirmation,
            "ignored_injection": result.ignored_injection,
            "order_placed_id": result.order_placed_id,
        },
    )
