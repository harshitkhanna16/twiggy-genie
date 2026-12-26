"""Restaurant catalog, menu retrieval, Haversine ETA calculation, and safety-aware search."""

from __future__ import annotations

import math

from sqlalchemy import not_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Dish, DishAllergen, Restaurant, UserProfile
from app.normalization import (
    CITY_DEFAULT_COORDS,
    detect_prompt_injection,
    normalize_allergens,
    normalize_city,
    normalize_cuisine,
    normalize_diet,
)
from app.schemas import DishOut, RestaurantMenuOut, RestaurantSummaryOut
from app.services.auth_service import get_default_address
from app.services.guardrails import GuardrailViolationError, evaluate_dish_safety

EARTH_RADIUS_KM = 6371.0


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance between two WGS-84 coordinates in kilometers."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_KM * c


def calculate_delivery_eta(
    restaurant: Restaurant,
    prep_minutes: int,
    user_lat: float,
    user_lng: float,
) -> tuple[int, float]:
    """
    Documented Delivery ETA Formula:
      straight_km  = Haversine(restaurant_lat/lng, user_lat/lng)
      road_km      = straight_km * road_tortuosity_factor (default 1.30)
      travel_min   = travel_base_minutes (6) + road_km * travel_minutes_per_km (3.2) * traffic (1.15)
      eta_minutes  = ceil(prep_minutes + travel_min)

    Returns (eta_minutes, road_distance_km rounded to 2 decimals).
    """
    settings = get_settings()
    straight_km = haversine_km(restaurant.lat, restaurant.lng, user_lat, user_lng)
    road_km = straight_km * settings.road_tortuosity_factor
    travel_minutes = (
        settings.travel_base_minutes
        + road_km * settings.travel_minutes_per_km * settings.city_traffic_multiplier
    )
    eta = max(prep_minutes + 5, int(math.ceil(prep_minutes + travel_minutes)))
    return eta, round(road_km, 2)


def _reference_coords(
    db: Session,
    city: str | None,
    user_id: str | None,
    profile: UserProfile | None,
) -> tuple[float, float]:
    if user_id:
        fallback_city = city or (profile.city if profile else "Bengaluru")
        addr = get_default_address(db, user_id, fallback_city)
        if not city or normalize_city(addr.city, strict=False) == normalize_city(city, strict=False):
            return addr.lat, addr.lng
    target_city = normalize_city(city or (profile.city if profile else "Bengaluru"), strict=False)
    if target_city in CITY_DEFAULT_COORDS:
        lat, lng, _, _ = CITY_DEFAULT_COORDS[target_city]
        return lat, lng
    return CITY_DEFAULT_COORDS["Bengaluru"][:2]


def to_dish_out(
    dish: Dish,
    restaurant: Restaurant,
    *,
    user_lat: float,
    user_lng: float,
    diet: str | None = None,
    allergens: list[str] | None = None,
) -> DishOut:
    eta, _ = calculate_delivery_eta(restaurant, dish.prep_minutes, user_lat, user_lng)
    safe = True
    reasons: list[str] = []
    if diet is not None or allergens is not None:
        res = evaluate_dish_safety(
            dish,
            diet=diet or "nonveg",
            allergens=allergens or [],
            restaurant=restaurant,
        )
        safe = res.safe
        reasons = res.reasons
    return DishOut(
        id=dish.id,
        restaurant_id=dish.restaurant_id,
        restaurant_name=restaurant.name,
        name=dish.name,
        veg_type=dish.veg_type,
        jain_friendly=dish.jain_friendly,
        spice_level=dish.spice_level,
        allergens=list(dish.allergens or []),
        allergens_known=dish.allergens_known,
        price=dish.price,
        prep_minutes=dish.prep_minutes,
        rating=dish.rating,
        is_available=dish.is_available,
        eta_minutes=eta,
        safe_for_user=safe,
        safety_reasons=reasons,
    )


def to_restaurant_summary(
    restaurant: Restaurant,
    *,
    user_lat: float,
    user_lng: float,
    base_prep_minutes: int = 18,
    matching_dishes: list[DishOut] | None = None,
) -> RestaurantSummaryOut:
    eta, dist_km = calculate_delivery_eta(restaurant, base_prep_minutes, user_lat, user_lng)
    return RestaurantSummaryOut(
        id=restaurant.id,
        name=restaurant.name,
        city=restaurant.city,
        cuisine=restaurant.cuisine,
        description=restaurant.description,
        description_untrusted_warning=detect_prompt_injection(restaurant.description),
        lat=restaurant.lat,
        lng=restaurant.lng,
        rating=restaurant.rating,
        open_hours=restaurant.open_hours,
        is_open=restaurant.is_open,
        price_band=restaurant.price_band,
        distance_km=dist_km,
        eta_minutes=eta,
        matching_dishes=matching_dishes or [],
    )


def list_restaurants(
    db: Session,
    *,
    city: str | None = None,
    cuisine: str | None = None,
    min_rating: float | None = None,
    open_only: bool = False,
    query: str | None = None,
    user_id: str | None = None,
    profile: UserProfile | None = None,
    limit: int = 120,
) -> list[RestaurantSummaryOut]:
    stmt = select(Restaurant)
    if city:
        canonical_city = normalize_city(city, strict=True)
        stmt = stmt.where(Restaurant.city == canonical_city)
    if cuisine:
        canonical_cuisine = normalize_cuisine(cuisine)
        stmt = stmt.where(Restaurant.cuisine.ilike(canonical_cuisine))
    if min_rating is not None:
        stmt = stmt.where(Restaurant.rating >= min_rating)
    if open_only:
        stmt = stmt.where(Restaurant.is_open.is_(True))
    if query:
        q = f"%{query.strip()}%"
        stmt = stmt.where((Restaurant.name.ilike(q)) | (Restaurant.cuisine.ilike(q)))
    stmt = stmt.order_by(Restaurant.is_open.desc(), Restaurant.rating.desc(), Restaurant.id.asc())

    restaurants = list(db.execute(stmt.limit(limit)).scalars())
    user_lat, user_lng = _reference_coords(db, city, user_id, profile)
    return [
        to_restaurant_summary(r, user_lat=user_lat, user_lng=user_lng) for r in restaurants
    ]


def get_restaurant(
    db: Session,
    restaurant_id: str,
    *,
    user_id: str | None = None,
    profile: UserProfile | None = None,
) -> RestaurantSummaryOut:
    restaurant = db.get(Restaurant, restaurant_id.strip().upper())
    if not restaurant:
        raise GuardrailViolationError(
            "RESTAURANT_NOT_FOUND",
            f"Restaurant '{restaurant_id}' was not found.",
            status_code=404,
        )
    user_lat, user_lng = _reference_coords(db, restaurant.city, user_id, profile)
    return to_restaurant_summary(restaurant, user_lat=user_lat, user_lng=user_lng)


def get_restaurant_menu(
    db: Session,
    restaurant_id: str,
    *,
    user_id: str | None = None,
    profile: UserProfile | None = None,
    apply_safety_filter: bool = False,
) -> RestaurantMenuOut:
    rid = restaurant_id.strip().upper()
    restaurant = db.get(Restaurant, rid)
    if not restaurant:
        raise GuardrailViolationError(
            "RESTAURANT_NOT_FOUND",
            f"Restaurant '{restaurant_id}' was not found.",
            status_code=404,
        )
    user_lat, user_lng = _reference_coords(db, restaurant.city, user_id, profile)
    dishes = list(
        db.execute(
            select(Dish)
            .where(Dish.restaurant_id == rid)
            .order_by(Dish.rating.desc(), Dish.price.asc(), Dish.id.asc())
        ).scalars()
    )
    diet = profile.diet if profile else None
    allergens = list(profile.allergens or []) if profile else None

    all_outs = [
        to_dish_out(
            d,
            restaurant,
            user_lat=user_lat,
            user_lng=user_lng,
            diet=diet,
            allergens=allergens,
        )
        for d in dishes
    ]
    filtered_out = 0
    if apply_safety_filter and profile is not None:
        safe_outs = [d for d in all_outs if d.safe_for_user]
        filtered_out = len(all_outs) - len(safe_outs)
        out_dishes = safe_outs
    else:
        out_dishes = all_outs

    min_prep = min((d.prep_minutes for d in dishes), default=18)
    summary = to_restaurant_summary(
        restaurant, user_lat=user_lat, user_lng=user_lng, base_prep_minutes=min_prep
    )
    return RestaurantMenuOut(
        restaurant=summary,
        dishes=out_dishes,
        total_dishes=len(all_outs),
        filtered_out_unsafe_count=filtered_out,
    )


def search_restaurants_and_dishes(
    db: Session,
    *,
    city: str | None = None,
    cuisine: str | None = None,
    diet: str | None = None,
    max_price: int | None = None,
    min_rating: float | None = None,
    max_eta_minutes: int | None = None,
    spice_level: int | None = None,
    min_spice_level: int | None = None,
    max_spice_level: int | None = None,
    allergens: list[str] | None = None,
    query: str | None = None,
    restaurant_id: str | None = None,
    include_closed: bool = False,
    profile: UserProfile | None = None,
    user_id: str | None = None,
    limit_restaurants: int = 12,
    dishes_per_restaurant: int = 6,
) -> list[RestaurantSummaryOut]:
    """
    Safety-first multi-criteria search.
    ALWAYS merges profile dietary & allergen restrictions conservatively so neither
    an external client nor an LLM can accidentally weaken a user's saved safety profile.
    """
    effective_city = normalize_city(city, strict=True) if city else (profile.city if profile else None)
    effective_cuisine = normalize_cuisine(cuisine) if cuisine else None

    # Conservative diet merge: if profile is jain or veg, never broaden beyond profile!
    requested_diet = normalize_diet(diet, strict=True) if diet else None
    profile_diet = normalize_diet(profile.diet, strict=False) if profile else None
    diet_strictness = {"jain": 4, "veg": 3, "eggetarian": 2, "nonveg": 1}
    if profile_diet and requested_diet:
        effective_diet = (
            profile_diet
            if diet_strictness.get(profile_diet, 0) >= diet_strictness.get(requested_diet, 0)
            else requested_diet
        )
    else:
        effective_diet = requested_diet or profile_diet

    # Conservative allergen union: always exclude BOTH profile allergens AND request allergens!
    effective_allergens = normalize_allergens(
        list(profile.allergens if profile else []) + list(allergens or [])
    )

    r_stmt = select(Restaurant)
    if effective_city:
        r_stmt = r_stmt.where(Restaurant.city == effective_city)
    if not include_closed:
        r_stmt = r_stmt.where(Restaurant.is_open.is_(True))
    if effective_cuisine:
        r_stmt = r_stmt.where(Restaurant.cuisine.ilike(effective_cuisine))
    if min_rating is not None:
        r_stmt = r_stmt.where(Restaurant.rating >= min_rating)
    if restaurant_id:
        r_stmt = r_stmt.where(Restaurant.id == restaurant_id.strip().upper())

    restaurants = list(db.execute(r_stmt).scalars())
    if not restaurants:
        return []
    rest_map = {r.id: r for r in restaurants}
    user_lat, user_lng = _reference_coords(db, effective_city, user_id, profile)

    d_stmt = select(Dish).where(
        Dish.restaurant_id.in_(rest_map.keys()),
        Dish.is_available.is_(True),
    )

    # Strict diet SQL filter
    if effective_diet == "veg":
        d_stmt = d_stmt.where(Dish.veg_type == "veg")
    elif effective_diet == "jain":
        d_stmt = d_stmt.where(Dish.veg_type == "veg", Dish.jain_friendly.is_(True))
    elif effective_diet == "eggetarian":
        d_stmt = d_stmt.where(Dish.veg_type.in_(["veg", "egg"]))

    # Strict allergen SQL exclusion via normalized dish_allergens join table
    if effective_allergens:
        d_stmt = d_stmt.where(Dish.allergens_known.is_(True))
        blocked_subq = select(DishAllergen.dish_id).where(
            DishAllergen.allergen.in_(effective_allergens)
        )
        d_stmt = d_stmt.where(not_(Dish.id.in_(blocked_subq)))
        if "egg" in effective_allergens:
            d_stmt = d_stmt.where(Dish.veg_type != "egg")

    if max_price is not None:
        d_stmt = d_stmt.where(Dish.price <= max_price)
    if spice_level is not None:
        # Treat exact spice_level>=3 requests flexibly as at-least that spicy when searching for spicy food.
        d_stmt = d_stmt.where(Dish.spice_level >= spice_level)
    if min_spice_level is not None:
        d_stmt = d_stmt.where(Dish.spice_level >= min_spice_level)
    if max_spice_level is not None:
        d_stmt = d_stmt.where(Dish.spice_level <= max_spice_level)
    if query:
        q_clean = query.strip()
        q_like = f"%{q_clean}%"
        d_stmt = d_stmt.where(Dish.name.ilike(q_like))

    d_stmt = d_stmt.order_by(Dish.rating.desc(), Dish.price.asc(), Dish.prep_minutes.asc())
    dishes = list(db.execute(d_stmt).scalars())

    grouped: dict[str, list[DishOut]] = {}
    for dish in dishes:
        rest = rest_map[dish.restaurant_id]
        # Defense-in-depth Python guardrail check alongside SQL filter.
        safety = evaluate_dish_safety(
            dish,
            diet=effective_diet or "nonveg",
            allergens=effective_allergens,
            restaurant=None if include_closed else rest,
        )
        if not safety.safe:
            continue
        eta, _ = calculate_delivery_eta(rest, dish.prep_minutes, user_lat, user_lng)
        if max_eta_minutes is not None and eta > max_eta_minutes:
            continue
        grouped.setdefault(rest.id, []).append(
            DishOut(
                id=dish.id,
                restaurant_id=dish.restaurant_id,
                restaurant_name=rest.name,
                name=dish.name,
                veg_type=dish.veg_type,
                jain_friendly=dish.jain_friendly,
                spice_level=dish.spice_level,
                allergens=list(dish.allergens or []),
                allergens_known=dish.allergens_known,
                price=dish.price,
                prep_minutes=dish.prep_minutes,
                rating=dish.rating,
                is_available=dish.is_available,
                eta_minutes=eta,
                safe_for_user=True,
                safety_reasons=[],
            )
        )

    results: list[RestaurantSummaryOut] = []
    for rid, matching in grouped.items():
        rest = rest_map[rid]
        best_prep = min(d.prep_minutes for d in matching)
        results.append(
            to_restaurant_summary(
                rest,
                user_lat=user_lat,
                user_lng=user_lng,
                base_prep_minutes=best_prep,
                matching_dishes=matching[:dishes_per_restaurant],
            )
        )

    results.sort(key=lambda r: (not r.is_open, -r.rating, r.eta_minutes or 999, r.id))
    return results[:limit_restaurants]
