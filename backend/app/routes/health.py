"""Health & readiness endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import Dish, Restaurant

router = APIRouter(tags=["health"])


@router.get("/health")
@router.get("/api/health")
def health_check(db: Session = Depends(get_db)) -> dict:
    settings = get_settings()
    restaurants = db.execute(select(func.count(Restaurant.id))).scalar_one()
    dishes = db.execute(select(func.count(Dish.id))).scalar_one()
    return {
        "status": "ok",
        "service": "twiggy-genie",
        "environment": settings.environment,
        "llm_mode": settings.active_llm_mode(),
        "mcp_endpoint": "/mcp",
        "restaurants_seeded": restaurants,
        "dishes_seeded": dishes,
    }
