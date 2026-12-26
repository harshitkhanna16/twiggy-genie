"""Restaurant, menu, and multi-criteria search endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import UserProfile
from app.normalization import normalize_allergens
from app.schemas import RestaurantMenuOut, RestaurantSummaryOut
from app.security import decode_access_token, extract_bearer_from_header
from app.services.auth_service import get_user_profile_record
from app.services.catalog_service import (
    get_restaurant,
    get_restaurant_menu,
    list_restaurants,
    search_restaurants_and_dishes,
)

router = APIRouter(prefix="/api", tags=["catalog"])


def _optional_auth_context(
    request: Request, db: Session
) -> tuple[str | None, UserProfile | None]:
    raw = extract_bearer_from_header(request.headers.get("Authorization"))
    if not raw:
        return None, None
    try:
        principal = decode_access_token(raw)
        profile = get_user_profile_record(db, principal.user_id)
        return principal.user_id, profile
    except Exception:
        return None, None


@router.get("/restaurants", response_model=list[RestaurantSummaryOut])
def api_list_restaurants(
    request: Request,
    city: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    min_rating: float | None = Query(default=None, ge=0, le=5),
    open_only: bool = Query(default=False),
    q: str | None = Query(default=None),
    limit: int = Query(default=120, ge=1, le=200),
    db: Session = Depends(get_db),
) -> list[RestaurantSummaryOut]:
    user_id, profile = _optional_auth_context(request, db)
    return list_restaurants(
        db,
        city=city,
        cuisine=cuisine,
        min_rating=min_rating,
        open_only=open_only,
        query=q,
        user_id=user_id,
        profile=profile,
        limit=limit,
    )


@router.get("/restaurants/{restaurant_id}", response_model=RestaurantSummaryOut)
def api_get_restaurant(
    restaurant_id: str,
    request: Request,
    db: Session = Depends(get_db),
) -> RestaurantSummaryOut:
    user_id, profile = _optional_auth_context(request, db)
    return get_restaurant(db, restaurant_id, user_id=user_id, profile=profile)


@router.get("/restaurants/{restaurant_id}/menu", response_model=RestaurantMenuOut)
def api_get_restaurant_menu(
    restaurant_id: str,
    request: Request,
    safe_only: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> RestaurantMenuOut:
    user_id, profile = _optional_auth_context(request, db)
    return get_restaurant_menu(
        db,
        restaurant_id,
        user_id=user_id,
        profile=profile,
        apply_safety_filter=safe_only,
    )


@router.get("/search", response_model=list[RestaurantSummaryOut])
def api_search(
    request: Request,
    city: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    diet: str | None = Query(default=None),
    max_price: int | None = Query(default=None, gt=0),
    min_rating: float | None = Query(default=None, ge=0, le=5),
    max_eta_minutes: int | None = Query(default=None, gt=0),
    spice_level: int | None = Query(default=None, ge=0, le=5),
    min_spice_level: int | None = Query(default=None, ge=0, le=5),
    max_spice_level: int | None = Query(default=None, ge=0, le=5),
    allergens: str | None = Query(default=None, description="Comma-separated allergen exclusions"),
    q: str | None = Query(default=None),
    include_closed: bool = Query(default=False),
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
) -> list[RestaurantSummaryOut]:
    user_id, profile = _optional_auth_context(request, db)
    parsed_allergens = (
        normalize_allergens([a.strip() for a in allergens.split(",") if a.strip()])
        if allergens
        else None
    )
    return search_restaurants_and_dishes(
        db,
        city=city,
        cuisine=cuisine,
        diet=diet,
        max_price=max_price,
        min_rating=min_rating,
        max_eta_minutes=max_eta_minutes,
        spice_level=spice_level,
        min_spice_level=min_spice_level,
        max_spice_level=max_spice_level,
        allergens=parsed_allergens,
        query=q,
        include_closed=include_closed,
        profile=profile,
        user_id=user_id,
        limit_restaurants=limit,
    )
