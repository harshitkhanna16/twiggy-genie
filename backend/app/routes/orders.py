"""Authenticated order preview, placement, listing, tracking, cancellation, and SSE streaming."""

from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.db import SessionLocal, get_db
from app.models import User
from app.schemas import OrderOut, OrderPreviewOut, PlaceOrderRequest, PreviewOrderRequest
from app.security import get_current_user
from app.services.order_service import (
    advance_due_orders,
    cancel_order,
    get_order,
    list_orders,
    place_order,
    preview_order,
)

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.post("/preview", response_model=OrderPreviewOut)
def api_preview_order(
    payload: PreviewOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderPreviewOut:
    return preview_order(
        db,
        current_user.id,
        delivery_instructions=payload.delivery_instructions,
        address_id=payload.address_id,
        confirm_high_value=payload.confirm_high_value,
    )


@router.post("", response_model=OrderOut, status_code=201)
def api_place_order(
    payload: PlaceOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderOut:
    return place_order(db, current_user.id, confirmation_id=payload.confirmation_id)


@router.get("", response_model=list[OrderOut])
def api_list_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[OrderOut]:
    return list_orders(db, current_user.id)


@router.get("/{order_id}", response_model=OrderOut)
def api_get_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderOut:
    return get_order(db, current_user.id, order_id)


@router.post("/{order_id}/cancel", response_model=OrderOut)
def api_cancel_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderOut:
    return cancel_order(db, current_user.id, order_id)


@router.get("/{order_id}/stream")
async def api_stream_order_status(
    order_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
) -> StreamingResponse:
    """Server-Sent Events stream delivering real-time order lifecycle transitions."""
    user_id = current_user.id

    # Verify access synchronously before starting stream.
    with SessionLocal() as db:
        initial = get_order(db, user_id, order_id)

    async def event_generator():
        last_status = None
        last_len = 0
        yield f"data: {json.dumps(initial.model_dump(mode='json'))}\n\n"
        last_status = initial.status
        last_len = len(initial.history)
        if last_status in ("DELIVERED", "CANCELLED"):
            return

        for _ in range(180):
            if await request.is_disconnected():
                break
            await asyncio.sleep(2.0)
            with SessionLocal() as db:
                advance_due_orders(db)
                current = get_order(db, user_id, order_id)
            if current.status != last_status or len(current.history) != last_len:
                last_status = current.status
                last_len = len(current.history)
                yield f"data: {json.dumps(current.model_dump(mode='json'))}\n\n"
            if last_status in ("DELIVERED", "CANCELLED"):
                break

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
