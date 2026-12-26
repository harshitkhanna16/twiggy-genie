"""Background asyncio worker driving the deterministic Twiggy order lifecycle."""

from __future__ import annotations

import asyncio
import logging

from app.config import get_settings
from app.db import SessionLocal
from app.services.order_service import advance_due_orders

logger = logging.getLogger(__name__)


async def run_lifecycle_worker(stop_event: asyncio.Event) -> None:
    settings = get_settings()
    poll_seconds = max(0.5, float(settings.lifecycle_poll_seconds))
    logger.info(
        "Order lifecycle simulator started (poll=%.1fs, step=%ss).",
        poll_seconds,
        settings.lifecycle_step_seconds,
    )
    while not stop_event.is_set():
        try:
            with SessionLocal() as db:
                moved = advance_due_orders(db)
                if moved:
                    logger.info("Order lifecycle advanced %d order(s).", moved)
        except Exception:
            logger.exception("Error while advancing order lifecycle.")
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=poll_seconds)
        except TimeoutError:
            continue
    logger.info("Order lifecycle simulator stopped.")
