"""Single-user transactional cart service with safety guardrails and confirmation invalidation."""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Cart, CartItem, Dish, OrderConfirmation, Restaurant, UserProfile
from app.schemas import CartItemOut, CartOut
from app.services.auth_service import get_default_address, get_user_profile_record
from app.services.catalog_service import calculate_delivery_eta
from app.services.guardrails import (
    GuardrailViolationError,
    check_high_value_threshold,
    compute_pricing,
    enforce_dish_for_profile,
)


def _new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:16]}"


def _utcnow() -> datetime:
    return datetime.now(UTC)


def get_or_create_cart(db: Session, user_id: str) -> Cart:
    cart = db.execute(select(Cart).where(Cart.user_id == user_id)).scalar_one_or_none()
    if not cart:
        cart = Cart(id=_new_id("cart"), user_id=user_id, version=1)
        db.add(cart)
        db.flush()
    return cart


def invalidate_pending_confirmations(db: Session, user_id: str, cart_id: str) -> None:
    """Whenever a cart mutates, immediately invalidate every unused confirmation for that user."""
    now = _utcnow()
    pending = list(
        db.execute(
            select(OrderConfirmation).where(
                OrderConfirmation.user_id == user_id,
                OrderConfirmation.cart_id == cart_id,
                OrderConfirmation.used_at.is_(None),
                OrderConfirmation.invalidated_at.is_(None),
            )
        ).scalars()
    )
    for conf in pending:
        conf.invalidated_at = now


def compute_cart_fingerprint(
    cart: Cart,
    restaurant: Restaurant | None,
    items: list[CartItem],
    dish_map: dict[str, Dish],
    address_id: str,
    profile: UserProfile,
    pricing: dict[str, float],
) -> str:
    """Deterministic SHA-256 fingerprint detecting ANY change in cart, prices, status, address, or profile."""
    canonical = {
        "cart_id": cart.id,
        "restaurant_id": restaurant.id if restaurant else None,
        "restaurant_is_open": bool(restaurant.is_open) if restaurant else False,
        "address_id": address_id,
        "profile_diet": profile.diet,
        "profile_allergens": sorted(list(profile.allergens or [])),
        "profile_budget": profile.budget,
        "pricing": pricing,
        "items": sorted(
            [
                {
                    "dish_id": item.dish_id,
                    "qty": item.quantity,
                    "snapshot_price": item.unit_price_snapshot,
                    "live_price": dish_map[item.dish_id].price,
                    "veg_type": dish_map[item.dish_id].veg_type,
                    "jain_friendly": bool(dish_map[item.dish_id].jain_friendly),
                    "allergens": sorted(list(dish_map[item.dish_id].allergens or [])),
                    "is_available": bool(dish_map[item.dish_id].is_available),
                }
                for item in items
            ],
            key=lambda x: x["dish_id"],
        ),
    }
    blob = json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(blob).hexdigest()


def build_cart_out(db: Session, user_id: str) -> CartOut:
    cart = get_or_create_cart(db, user_id)
    profile = get_user_profile_record(db, user_id)
    items = list(
        db.execute(
            select(CartItem)
            .where(CartItem.cart_id == cart.id)
            .order_by(CartItem.created_at.asc(), CartItem.id.asc())
        ).scalars()
    )

    if not items:
        return CartOut(
            cart_id=cart.id,
            version=cart.version,
            restaurant_id=None,
            restaurant_name=None,
            restaurant_city=None,
            restaurant_is_open=None,
            items=[],
            item_count=0,
            subtotal=0.0,
            gst_rate=compute_pricing(0.0)["gst_rate"],
            gst_amount=0.0,
            delivery_fee=0.0,
            platform_fee=0.0,
            grand_total=0.0,
            eta_minutes=None,
            distance_km=None,
            exceeds_budget=False,
            user_budget=profile.budget,
            requires_high_value_reconfirmation=False,
        )

    dish_ids = [i.dish_id for i in items]
    dishes = list(db.execute(select(Dish).where(Dish.id.in_(dish_ids))).scalars())
    dish_map = {d.id: d for d in dishes}
    restaurant = db.get(Restaurant, cart.restaurant_id) if cart.restaurant_id else None
    if restaurant is None and dishes:
        restaurant = db.get(Restaurant, dishes[0].restaurant_id)

    item_outs: list[CartItemOut] = []
    subtotal = 0
    max_prep = 10
    total_qty = 0

    for item in items:
        dish = dish_map[item.dish_id]
        line_total = dish.price * item.quantity
        subtotal += line_total
        total_qty += item.quantity
        max_prep = max(max_prep, dish.prep_minutes)
        item_outs.append(
            CartItemOut(
                id=item.id,
                dish_id=dish.id,
                dish_name=dish.name,
                restaurant_id=dish.restaurant_id,
                restaurant_name=restaurant.name if restaurant else dish.restaurant_id,
                veg_type=dish.veg_type,
                jain_friendly=dish.jain_friendly,
                spice_level=dish.spice_level,
                allergens=list(dish.allergens or []),
                unit_price=item.unit_price_snapshot,
                current_price=dish.price,
                quantity=item.quantity,
                line_total=line_total,
                prep_minutes=dish.prep_minutes,
            )
        )

    pricing = compute_pricing(subtotal)
    eta_minutes: int | None = None
    distance_km: float | None = None
    if restaurant is not None:
        addr = get_default_address(db, user_id, profile.city)
        eta_minutes, distance_km = calculate_delivery_eta(restaurant, max_prep, addr.lat, addr.lng)

    exceeds_budget = (
        profile.budget is not None and pricing["grand_total"] > float(profile.budget) + 1e-6
    )

    return CartOut(
        cart_id=cart.id,
        version=cart.version,
        restaurant_id=restaurant.id if restaurant else None,
        restaurant_name=restaurant.name if restaurant else None,
        restaurant_city=restaurant.city if restaurant else None,
        restaurant_is_open=restaurant.is_open if restaurant else None,
        items=item_outs,
        item_count=total_qty,
        subtotal=pricing["subtotal"],
        gst_rate=pricing["gst_rate"],
        gst_amount=pricing["gst_amount"],
        delivery_fee=pricing["delivery_fee"],
        platform_fee=pricing["platform_fee"],
        grand_total=pricing["grand_total"],
        eta_minutes=eta_minutes,
        distance_km=distance_km,
        exceeds_budget=exceeds_budget,
        user_budget=profile.budget,
        requires_high_value_reconfirmation=check_high_value_threshold(pricing["grand_total"]),
    )


def add_item_to_cart(
    db: Session,
    user_id: str,
    *,
    dish_id: str,
    quantity: int = 1,
    replace_cart: bool = False,
) -> CartOut:
    if quantity < 1 or quantity > 50:
        raise GuardrailViolationError(
            "INVALID_QUANTITY",
            "Quantity must be between 1 and 50.",
            status_code=422,
        )

    did = dish_id.strip().upper()
    dish = db.get(Dish, did)
    if not dish:
        raise GuardrailViolationError(
            "DISH_NOT_FOUND",
            f"Dish '{dish_id}' was not found.",
            status_code=404,
        )

    restaurant = db.get(Restaurant, dish.restaurant_id)
    if not restaurant:
        raise GuardrailViolationError(
            "RESTAURANT_NOT_FOUND",
            f"Restaurant for dish '{did}' was not found.",
            status_code=404,
        )

    profile = get_user_profile_record(db, user_id)

    # Hard backend guardrails: open status, availability, diet, and allergens.
    enforce_dish_for_profile(dish, restaurant, profile)

    # Note: Enforce single-restaurant cart integrity; caller can pass replace_cart=True.
    cart = get_or_create_cart(db, user_id)
    existing_items = list(
        db.execute(select(CartItem).where(CartItem.cart_id == cart.id)).scalars()
    )

    if existing_items and cart.restaurant_id and cart.restaurant_id != restaurant.id:
        if not replace_cart:
            cur_rest = db.get(Restaurant, cart.restaurant_id)
            cur_name = cur_rest.name if cur_rest else cart.restaurant_id
            raise GuardrailViolationError(
                "RESTAURANT_CONFLICT",
                (
                    f"Your cart currently has items from {cur_name} ({cart.restaurant_id}). "
                    f"Clear the cart or pass replace_cart=true to switch to {restaurant.name} ({restaurant.id})."
                ),
                status_code=409,
                details={
                    "current_restaurant_id": cart.restaurant_id,
                    "new_restaurant_id": restaurant.id,
                },
            )
        for old in existing_items:
            db.delete(old)
        db.flush()
        existing_items = []

    cart.restaurant_id = restaurant.id
    existing = next((i for i in existing_items if i.dish_id == dish.id), None)
    if existing:
        new_qty = existing.quantity + quantity
        if new_qty > 50:
            raise GuardrailViolationError(
                "INVALID_QUANTITY",
                "Maximum quantity per dish is 50.",
                status_code=422,
            )
        existing.quantity = new_qty
        existing.unit_price_snapshot = dish.price
    else:
        db.add(
            CartItem(
                id=_new_id("ci"),
                cart_id=cart.id,
                dish_id=dish.id,
                quantity=quantity,
                unit_price_snapshot=dish.price,
            )
        )

    cart.version += 1
    invalidate_pending_confirmations(db, user_id, cart.id)
    db.commit()
    return build_cart_out(db, user_id)


def update_cart_item(
    db: Session,
    user_id: str,
    *,
    item_id: str,
    quantity: int,
) -> CartOut:
    cart = get_or_create_cart(db, user_id)
    # Strict user isolation: item must belong to THIS user's cart!
    item = db.execute(
        select(CartItem).where(CartItem.id == item_id, CartItem.cart_id == cart.id)
    ).scalar_one_or_none()
    if not item:
        raise GuardrailViolationError(
            "CART_ITEM_NOT_FOUND",
            "Cart item not found.",
            status_code=404,
        )

    if quantity <= 0:
        db.delete(item)
        db.flush()
    else:
        if quantity > 50:
            raise GuardrailViolationError(
                "INVALID_QUANTITY",
                "Maximum quantity per dish is 50.",
                status_code=422,
            )
        dish = db.get(Dish, item.dish_id)
        rest = db.get(Restaurant, dish.restaurant_id) if dish else None
        profile = get_user_profile_record(db, user_id)
        if not dish or not rest:
            raise GuardrailViolationError("DISH_NOT_FOUND", "Dish no longer exists.", status_code=404)
        enforce_dish_for_profile(dish, rest, profile)
        item.quantity = quantity
        item.unit_price_snapshot = dish.price

    remaining = list(db.execute(select(CartItem).where(CartItem.cart_id == cart.id)).scalars())
    if not remaining:
        cart.restaurant_id = None

    cart.version += 1
    invalidate_pending_confirmations(db, user_id, cart.id)
    db.commit()
    return build_cart_out(db, user_id)


def remove_cart_item(db: Session, user_id: str, *, item_id: str) -> CartOut:
    return update_cart_item(db, user_id, item_id=item_id, quantity=0)


def clear_cart(db: Session, user_id: str) -> CartOut:
    cart = get_or_create_cart(db, user_id)
    items = list(db.execute(select(CartItem).where(CartItem.cart_id == cart.id)).scalars())
    for item in items:
        db.delete(item)
    cart.restaurant_id = None
    cart.version += 1
    invalidate_pending_confirmations(db, user_id, cart.id)
    db.commit()
    return build_cart_out(db, user_id)
