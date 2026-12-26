"""Order preview, cryptographically signed confirmation flow, atomic placement, tracking, and cancellation."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import (
    Address,
    CartItem,
    Dish,
    Order,
    OrderConfirmation,
    OrderItem,
    OrderStatusHistory,
    Restaurant,
)
from app.schemas import (
    AddressOut,
    OrderItemOut,
    OrderOut,
    OrderPreviewOut,
    OrderStatusEventOut,
)
from app.security import generate_confirmation_token, hash_token
from app.services.auth_service import get_default_address, get_user_profile_record
from app.services.cart_service import (
    build_cart_out,
    compute_cart_fingerprint,
    get_or_create_cart,
    invalidate_pending_confirmations,
)
from app.services.catalog_service import calculate_delivery_eta
from app.services.guardrails import (
    GuardrailViolationError,
    check_high_value_threshold,
    compute_pricing,
    enforce_budget,
    enforce_dish_for_profile,
)

# Strict order lifecycle state machine
ORDER_LIFECYCLE: tuple[str, ...] = (
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
)

NEXT_STATUS_MAP: dict[str, str] = {
    "PLACED": "ACCEPTED",
    "ACCEPTED": "PREPARING",
    "PREPARING": "OUT_FOR_DELIVERY",
    "OUT_FOR_DELIVERY": "DELIVERED",
}

CANCELLABLE_STATUSES: frozenset[str] = frozenset({"PLACED", "ACCEPTED"})


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _new_order_id() -> str:
    return f"ORD-{uuid.uuid4().hex[:10].upper()}"


def _to_order_out(order: Order) -> OrderOut:
    return OrderOut(
        id=order.id,
        restaurant_id=order.restaurant_id,
        restaurant_name=order.restaurant_name_snapshot,
        status=order.status,
        subtotal=order.subtotal,
        gst_amount=order.gst_amount,
        delivery_fee=order.delivery_fee,
        platform_fee=order.platform_fee,
        grand_total=order.grand_total,
        eta_minutes=order.eta_minutes,
        distance_km=order.distance_km,
        delivery_address=order.delivery_address_snapshot,
        delivery_instructions=order.delivery_instructions,
        estimated_delivery_at=_as_utc(order.estimated_delivery_at),
        created_at=_as_utc(order.created_at),
        updated_at=_as_utc(order.updated_at),
        can_cancel=order.status in CANCELLABLE_STATUSES,
        items=[
            OrderItemOut(
                id=i.id,
                dish_id=i.dish_id,
                dish_name=i.dish_name_snapshot,
                veg_type=i.veg_type_snapshot,
                jain_friendly=i.jain_friendly_snapshot,
                allergens=list(i.allergens_snapshot or []),
                unit_price=i.unit_price_snapshot,
                quantity=i.quantity,
                line_total=i.line_total,
            )
            for i in order.items
        ],
        history=[
            OrderStatusEventOut(
                from_status=h.from_status,
                to_status=h.to_status,
                reason=h.reason,
                actor=h.actor,
                created_at=_as_utc(h.created_at),
            )
            for h in order.history
        ],
    )


def _resolve_address(db: Session, user_id: str, fallback_city: str, address_id: str | None) -> Address:
    if address_id:
        addr = db.execute(
            select(Address).where(Address.id == address_id, Address.user_id == user_id)
        ).scalar_one_or_none()
        if not addr:
            raise GuardrailViolationError(
                "ADDRESS_NOT_FOUND",
                "Selected delivery address was not found for your account.",
                status_code=404,
            )
        return addr
    return get_default_address(db, user_id, fallback_city)


def _load_validated_cart_state(
    db: Session,
    user_id: str,
    address_id: str | None = None,
    *,
    enforce_budget_limit: bool = False,
):
    profile = get_user_profile_record(db, user_id)
    cart = get_or_create_cart(db, user_id)
    items = list(
        db.execute(
            select(CartItem)
            .where(CartItem.cart_id == cart.id)
            .order_by(CartItem.created_at.asc(), CartItem.id.asc())
        ).scalars()
    )
    if not items:
        raise GuardrailViolationError(
            "EMPTY_CART",
            "Your cart is empty. Add at least one dish before previewing or placing an order.",
            status_code=400,
        )

    dish_ids = [i.dish_id for i in items]
    dishes = list(db.execute(select(Dish).where(Dish.id.in_(dish_ids))).scalars())
    dish_map = {d.id: d for d in dishes}
    if len(dish_map) != len(dish_ids):
        raise GuardrailViolationError(
            "DISH_NOT_FOUND",
            "One or more items in your cart are no longer available in the catalog.",
            status_code=404,
        )

    rest_ids = {dish_map[i.dish_id].restaurant_id for i in items}
    if len(rest_ids) > 1:
        raise GuardrailViolationError(
            "RESTAURANT_CONFLICT",
            "All items in an order must come from a single restaurant.",
            status_code=409,
        )
    restaurant = db.get(Restaurant, next(iter(rest_ids)))
    if not restaurant:
        raise GuardrailViolationError("RESTAURANT_NOT_FOUND", "Restaurant not found.", status_code=404)
    if not restaurant.is_open:
        raise GuardrailViolationError(
            "RESTAURANT_CLOSED",
            f"'{restaurant.name}' is currently closed and cannot accept orders.",
            status_code=409,
        )

    subtotal = 0
    max_prep = 10
    for item in items:
        dish = dish_map[item.dish_id]
        enforce_dish_for_profile(dish, restaurant, profile)
        subtotal += dish.price * item.quantity
        max_prep = max(max_prep, dish.prep_minutes)

    pricing = compute_pricing(subtotal)
    if enforce_budget_limit:
        enforce_budget(pricing["grand_total"], profile)

    address = _resolve_address(db, user_id, profile.city, address_id)
    eta_minutes, distance_km = calculate_delivery_eta(restaurant, max_prep, address.lat, address.lng)
    fingerprint = compute_cart_fingerprint(
        cart, restaurant, items, dish_map, address.id, profile, pricing
    )

    return profile, cart, restaurant, items, dish_map, address, pricing, eta_minutes, distance_km, fingerprint


def preview_order(
    db: Session,
    user_id: str,
    *,
    delivery_instructions: str | None = None,
    address_id: str | None = None,
    confirm_high_value: bool = False,
) -> OrderPreviewOut:
    """
    Validate cart against ALL safety rules and generate a CSPRNG, single-use,
    expiring confirmation ID bound strictly to the authenticated user & cart fingerprint.
    """
    settings = get_settings()
    (
        profile,
        cart,
        restaurant,
        _items,
        _dish_map,
        address,
        pricing,
        eta_minutes,
        distance_km,
        fingerprint,
    ) = _load_validated_cart_state(db, user_id, address_id, enforce_budget_limit=False)

    # Check if instructions are suspiciously attempting prompt injection — store safely as plain text.
    clean_instructions = delivery_instructions.strip() if delivery_instructions else None

    exceeds_budget = (
        profile.budget is not None and pricing["grand_total"] > float(profile.budget) + 1e-6
    )
    requires_hv = check_high_value_threshold(pricing["grand_total"])
    hv_reconfirmed = bool(requires_hv and confirm_high_value)

    warnings: list[str] = []
    if exceeds_budget:
        warnings.append(
            f"Grand total ₹{pricing['grand_total']:.2f} exceeds your saved budget of ₹{profile.budget}. "
            "Order placement will be blocked unless you reduce items or update your budget."
        )
    if requires_hv and not hv_reconfirmed:
        warnings.append(
            f"High-value order alert: Grand total ₹{pricing['grand_total']:.2f} exceeds "
            f"₹{settings.high_value_threshold_inr:.0f}. Explicit second confirmation is required before placing this order."
        )

    # Invalidate older unused confirmations for this user's cart so only the latest preview is valid.
    invalidate_pending_confirmations(db, user_id, cart.id)

    raw_token, token_digest = generate_confirmation_token()
    now = _utcnow()
    expires_at = now + timedelta(seconds=settings.confirmation_ttl_seconds)

    conf = OrderConfirmation(
        id=f"cfmr_{uuid.uuid4().hex[:16]}",
        token_hash=token_digest,
        user_id=user_id,
        cart_id=cart.id,
        cart_version=cart.version,
        cart_fingerprint=fingerprint,
        delivery_address_id=address.id,
        delivery_instructions=clean_instructions,
        subtotal=pricing["subtotal"],
        gst_amount=pricing["gst_amount"],
        delivery_fee=pricing["delivery_fee"],
        platform_fee=pricing["platform_fee"],
        grand_total=pricing["grand_total"],
        eta_minutes=eta_minutes,
        distance_km=distance_km,
        requires_high_value_reconfirmation=requires_hv,
        high_value_reconfirmed=hv_reconfirmed,
        expires_at=expires_at,
    )
    db.add(conf)
    db.commit()

    cart_out = build_cart_out(db, user_id)
    return OrderPreviewOut(
        confirmation_id=raw_token,
        expires_at=expires_at,
        expires_in_seconds=settings.confirmation_ttl_seconds,
        cart=cart_out,
        delivery_address=AddressOut.model_validate(address),
        delivery_instructions=clean_instructions,
        eta_minutes=eta_minutes,
        distance_km=distance_km,
        requires_high_value_reconfirmation=requires_hv,
        high_value_reconfirmed=hv_reconfirmed,
        high_value_threshold=settings.high_value_threshold_inr,
        exceeds_budget=exceeds_budget,
        user_budget=profile.budget,
        warnings=warnings,
    )


def place_order(db: Session, user_id: str, *, confirmation_id: str) -> OrderOut:
    """
    CRITICAL SECURITY GATE:
    Never places an order without a valid, unexpired, unused confirmation ID issued
    by preview_order for the EXACT same authenticated user and unchanged cart snapshot.
    Performs full atomic revalidation of restaurant open status, prices, diet, allergens,
    budget, high-value > ₹2,000 reconfirmation, and delivery address.
    """
    if not confirmation_id or not confirmation_id.strip():
        raise GuardrailViolationError(
            "CONFIRMATION_REQUIRED",
            "A valid confirmation_id from preview_order is required before placing an order.",
            status_code=400,
        )

    token_digest = hash_token(confirmation_id.strip())
    conf = db.execute(
        select(OrderConfirmation).where(OrderConfirmation.token_hash == token_digest)
    ).scalar_one_or_none()

    if not conf:
        raise GuardrailViolationError(
            "CONFIRMATION_INVALID",
            "Invalid confirmation_id. Call preview_order to generate a fresh confirmation.",
            status_code=403,
        )

    # Strict user isolation: never allow reusing another user's confirmation_id.
    if conf.user_id != user_id:
        raise GuardrailViolationError(
            "CONFIRMATION_FORBIDDEN",
            "This confirmation_id does not belong to the authenticated user.",
            status_code=403,
        )

    if conf.used_at is not None:
        raise GuardrailViolationError(
            "CONFIRMATION_ALREADY_USED",
            "This confirmation_id has already been used. Single-use enforcement rejected this request.",
            status_code=409,
        )

    if conf.invalidated_at is not None:
        raise GuardrailViolationError(
            "CONFIRMATION_INVALIDATED",
            "This confirmation_id was invalidated because your cart changed or a newer preview was created.",
            status_code=409,
        )

    now = _utcnow()
    if _as_utc(conf.expires_at) <= now:
        raise GuardrailViolationError(
            "CONFIRMATION_EXPIRED",
            "This confirmation_id has expired. Please run preview_order again.",
            status_code=410,
        )

    # Revalidate every single constraint against live DB state!
    (
        profile,
        cart,
        restaurant,
        items,
        dish_map,
        address,
        pricing,
        eta_minutes,
        distance_km,
        live_fingerprint,
    ) = _load_validated_cart_state(
        db,
        user_id,
        conf.delivery_address_id,
        enforce_budget_limit=True,
    )

    # Detect ANY mutation to cart version, items, live dish prices, restaurant open status,
    # user diet/allergen profile, budget, or delivery address since preview_order!
    if cart.id != conf.cart_id or cart.version != conf.cart_version:
        conf.invalidated_at = now
        db.commit()
        raise GuardrailViolationError(
            "CART_CHANGED_AFTER_PREVIEW",
            "Your cart changed after preview_order. Please preview your updated order again.",
            status_code=409,
        )

    if live_fingerprint != conf.cart_fingerprint:
        conf.invalidated_at = now
        db.commit()
        raise GuardrailViolationError(
            "PREVIEW_STALE",
            "Cart contents, dish prices, restaurant availability, address, or safety profile changed after preview_order. Please preview again.",
            status_code=409,
        )

    # Enforce double-confirmation for orders above ₹2,000!
    if conf.requires_high_value_reconfirmation and not conf.high_value_reconfirmed:
        raise GuardrailViolationError(
            "HIGH_VALUE_RECONFIRMATION_REQUIRED",
            (
                f"Order total ₹{pricing['grand_total']:.2f} exceeds ₹{get_settings().high_value_threshold_inr:.0f}. "
                "Please ask the user to explicitly reconfirm this high-value order, then call preview_order with confirm_high_value=true."
            ),
            status_code=428,
            details={
                "grand_total": pricing["grand_total"],
                "threshold": get_settings().high_value_threshold_inr,
            },
        )

    # Mark confirmation single-use atomically within the same transaction.
    conf.used_at = now
    settings = get_settings()
    order_id = _new_order_id()
    estimated_delivery_at = now + timedelta(minutes=eta_minutes)
    next_transition_at = now + timedelta(seconds=settings.lifecycle_step_seconds)

    order = Order(
        id=order_id,
        user_id=user_id,
        restaurant_id=restaurant.id,
        restaurant_name_snapshot=restaurant.name,
        confirmation_token_hash=token_digest,
        status="PLACED",
        subtotal=pricing["subtotal"],
        gst_amount=pricing["gst_amount"],
        delivery_fee=pricing["delivery_fee"],
        platform_fee=pricing["platform_fee"],
        grand_total=pricing["grand_total"],
        eta_minutes=eta_minutes,
        distance_km=distance_km,
        delivery_address_snapshot={
            "id": address.id,
            "label": address.label,
            "line1": address.line1,
            "area": address.area,
            "city": address.city,
            "pincode": address.pincode,
            "lat": address.lat,
            "lng": address.lng,
        },
        delivery_instructions=conf.delivery_instructions,
        estimated_delivery_at=estimated_delivery_at,
        next_transition_at=next_transition_at,
    )
    db.add(order)
    db.flush()

    for item in items:
        dish = dish_map[item.dish_id]
        db.add(
            OrderItem(
                id=f"oi_{uuid.uuid4().hex[:16]}",
                order_id=order.id,
                dish_id=dish.id,
                dish_name_snapshot=dish.name,
                veg_type_snapshot=dish.veg_type,
                jain_friendly_snapshot=dish.jain_friendly,
                allergens_snapshot=list(dish.allergens or []),
                unit_price_snapshot=dish.price,
                quantity=item.quantity,
                line_total=dish.price * item.quantity,
            )
        )

    db.add(
        OrderStatusHistory(
            order_id=order.id,
            from_status=None,
            to_status="PLACED",
            reason="Order placed with verified confirmation token.",
            actor="user",
            created_at=now,
        )
    )

    # Clear cart atomically after placing the order.
    for item in items:
        db.delete(item)
    cart.restaurant_id = None
    cart.version += 1

    db.commit()
    db.refresh(order)
    return _to_order_out(order)


def list_orders(db: Session, user_id: str) -> list[OrderOut]:
    advance_due_orders(db, user_id=user_id)
    orders = list(
        db.execute(
            select(Order).where(Order.user_id == user_id).order_by(Order.created_at.desc())
        ).scalars()
    )
    return [_to_order_out(o) for o in orders]


def get_order(db: Session, user_id: str, order_id: str) -> OrderOut:
    # Advance lazily on read so serverless deployments (e.g., Vercel) progress deterministically.
    advance_due_orders(db, user_id=user_id, order_id=order_id.strip())
    # Strict user isolation: returns 404 even if order belongs to another user.
    order = db.execute(
        select(Order).where(Order.id == order_id.strip(), Order.user_id == user_id)
    ).scalar_one_or_none()
    if not order:
        raise GuardrailViolationError(
            "ORDER_NOT_FOUND",
            f"Order '{order_id}' was not found.",
            status_code=404,
        )
    return _to_order_out(order)


def cancel_order(
    db: Session,
    user_id: str,
    order_id: str,
    *,
    reason: str | None = None,
) -> OrderOut:
    order = db.execute(
        select(Order).where(Order.id == order_id.strip(), Order.user_id == user_id)
    ).scalar_one_or_none()
    if not order:
        raise GuardrailViolationError(
            "ORDER_NOT_FOUND",
            f"Order '{order_id}' was not found.",
            status_code=404,
        )
    if order.status not in CANCELLABLE_STATUSES:
        raise GuardrailViolationError(
            "CANCELLATION_NOT_ALLOWED",
            f"Order '{order.id}' cannot be cancelled while in status '{order.status}'. Cancellation is only allowed in PLACED or ACCEPTED states.",
            status_code=409,
        )

    now = _utcnow()
    prev = order.status
    order.status = "CANCELLED"
    order.next_transition_at = None
    order.updated_at = now
    db.add(
        OrderStatusHistory(
            order_id=order.id,
            from_status=prev,
            to_status="CANCELLED",
            reason=reason or "Cancelled by user.",
            actor="user",
            created_at=now,
        )
    )
    db.commit()
    db.refresh(order)
    return _to_order_out(order)


def advance_due_orders(
    db: Session,
    *,
    now: datetime | None = None,
    user_id: str | None = None,
    order_id: str | None = None,
) -> int:
    """Advance eligible orders sequentially along PLACED→ACCEPTED→PREPARING→OUT_FOR_DELIVERY→DELIVERED.

    Loops per order so even if multiple steps elapsed between serverless requests, every
    intermediate status transition is recorded accurately in order_status_history.
    """
    ts = _as_utc(now) if now else _utcnow()
    settings = get_settings()
    stmt = select(Order).where(
        Order.status.in_(list(NEXT_STATUS_MAP.keys())),
        Order.next_transition_at.is_not(None),
        Order.next_transition_at <= ts,
    )
    if user_id:
        stmt = stmt.where(Order.user_id == user_id)
    if order_id:
        stmt = stmt.where(Order.id == order_id)

    due_orders = list(db.execute(stmt).scalars())
    reason_map = {
        "ACCEPTED": "Restaurant accepted your order.",
        "PREPARING": "Kitchen started preparing your food.",
        "OUT_FOR_DELIVERY": "Delivery partner picked up your order.",
        "DELIVERED": "Order delivered. Enjoy your meal!",
    }
    transitioned = 0
    for order in due_orders:
        steps = 0
        while (
            order.status in NEXT_STATUS_MAP
            and order.next_transition_at is not None
            and _as_utc(order.next_transition_at) <= ts
            and steps < len(ORDER_LIFECYCLE)
        ):
            due_ts = _as_utc(order.next_transition_at)
            step_ts = max(due_ts, _as_utc(order.updated_at))
            next_status = NEXT_STATUS_MAP[order.status]
            prev = order.status
            order.status = next_status
            order.updated_at = step_ts
            order.next_transition_at = (
                due_ts + timedelta(seconds=settings.lifecycle_step_seconds)
                if next_status in NEXT_STATUS_MAP
                else None
            )
            db.add(
                OrderStatusHistory(
                    order_id=order.id,
                    from_status=prev,
                    to_status=next_status,
                    reason=reason_map.get(next_status, f"Transitioned to {next_status}"),
                    actor="system",
                    created_at=step_ts,
                )
            )
            transitioned += 1
            steps += 1

    if transitioned:
        db.commit()
    return transitioned
