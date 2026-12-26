"""Non-negotiable backend safety guardrails for allergen, diet, budget, availability, and pricing."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from app.config import get_settings
from app.models import Dish, Restaurant, UserProfile
from app.normalization import normalize_allergens, normalize_diet


class GuardrailViolationError(Exception):
    """Structured domain error raised when a hard commerce or safety rule fails."""

    def __init__(
        self,
        code: str,
        message: str,
        *,
        status_code: int = 400,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}


@dataclass(frozen=True)
class SafetyCheckResult:
    safe: bool
    reasons: list[str]
    codes: list[str]


def compute_pricing(subtotal: float) -> dict[str, float]:
    """Single source of truth for GST, delivery fee, platform fee, and grand total."""
    settings = get_settings()
    sub = round(float(subtotal), 2)
    if sub <= 0:
        return {
            "subtotal": 0.0,
            "gst_rate": settings.gst_rate,
            "gst_amount": 0.0,
            "delivery_fee": 0.0,
            "platform_fee": 0.0,
            "grand_total": 0.0,
        }
    gst = round(sub * settings.gst_rate, 2)
    delivery = round(settings.delivery_fee_inr, 2)
    platform = round(settings.platform_fee_inr, 2)
    total = round(sub + gst + delivery + platform, 2)
    return {
        "subtotal": sub,
        "gst_rate": settings.gst_rate,
        "gst_amount": gst,
        "delivery_fee": delivery,
        "platform_fee": platform,
        "grand_total": total,
    }


def effective_dish_allergens(dish: Dish) -> set[str]:
    """Return normalized allergen set, defensively inferring egg from veg_type=='egg'."""
    tags = set(normalize_allergens(list(dish.allergens or [])))
    if dish.veg_type == "egg":
        tags.add("egg")
    return tags


def check_diet_compatibility(dish: Dish, diet: str) -> tuple[bool, str | None, str | None]:
    norm_diet = normalize_diet(diet, strict=False)
    vt = (dish.veg_type or "").lower()

    if norm_diet == "veg":
        if vt != "veg":
            return (
                False,
                "DIET_VIOLATION",
                f"'{dish.name}' is classified as '{vt}', which violates your vegetarian diet.",
            )
    elif norm_diet == "jain":
        if vt != "veg" or not bool(dish.jain_friendly):
            return (
                False,
                "DIET_VIOLATION",
                f"'{dish.name}' is not Jain-friendly (veg_type={vt}, jain_friendly={dish.jain_friendly}).",
            )
    elif norm_diet == "eggetarian":
        if vt not in ("veg", "egg"):
            return (
                False,
                "DIET_VIOLATION",
                f"'{dish.name}' is classified as '{vt}', which violates your eggetarian diet.",
            )
    elif norm_diet == "nonveg":
        return True, None, None
    return True, None, None


def check_allergen_compatibility(
    dish: Dish, user_allergens: list[str]
) -> tuple[bool, str | None, str | None]:
    blocked = set(normalize_allergens(user_allergens))
    if not blocked:
        return True, None, None

    if not dish.allergens_known or dish.allergens is None:
        return (
            False,
            "ALLERGEN_UNKNOWN",
            f"Allergen information for '{dish.name}' is unknown; blocked conservatively for your safety.",
        )

    dish_tags = effective_dish_allergens(dish)
    overlap = sorted(blocked.intersection(dish_tags))
    if overlap:
        return (
            False,
            "ALLERGEN_VIOLATION",
            f"'{dish.name}' contains restricted allergen(s): {', '.join(overlap)}.",
        )
    return True, None, None


def evaluate_dish_safety(
    dish: Dish,
    *,
    diet: str,
    allergens: list[str],
    restaurant: Restaurant | None = None,
) -> SafetyCheckResult:
    reasons: list[str] = []
    codes: list[str] = []

    if restaurant is not None and not restaurant.is_open:
        codes.append("RESTAURANT_CLOSED")
        reasons.append(f"'{restaurant.name}' is currently closed.")

    if not dish.is_available:
        codes.append("DISH_UNAVAILABLE")
        reasons.append(f"'{dish.name}' is currently unavailable.")

    ok_diet, diet_code, diet_msg = check_diet_compatibility(dish, diet)
    if not ok_diet and diet_code and diet_msg:
        codes.append(diet_code)
        reasons.append(diet_msg)

    ok_alg, alg_code, alg_msg = check_allergen_compatibility(dish, allergens)
    if not ok_alg and alg_code and alg_msg:
        codes.append(alg_code)
        reasons.append(alg_msg)

    return SafetyCheckResult(safe=len(codes) == 0, reasons=reasons, codes=codes)


def enforce_dish_for_profile(dish: Dish, restaurant: Restaurant, profile: UserProfile) -> None:
    """Raise GuardrailViolationError if adding or ordering dish violates any hard safety rule."""
    result = evaluate_dish_safety(
        dish,
        diet=profile.diet,
        allergens=list(profile.allergens or []),
        restaurant=restaurant,
    )
    if not result.safe:
        primary_code = result.codes[0]
        status_code = 409 if primary_code in ("RESTAURANT_CLOSED", "DISH_UNAVAILABLE") else 422
        raise GuardrailViolationError(
            primary_code,
            " ".join(result.reasons),
            status_code=status_code,
            details={"dish_id": dish.id, "restaurant_id": restaurant.id, "codes": result.codes},
        )


def check_high_value_threshold(grand_total: float) -> bool:
    return float(grand_total) > float(get_settings().high_value_threshold_inr)


def enforce_budget(grand_total: float, profile: UserProfile) -> None:
    if profile.budget is not None and float(grand_total) > float(profile.budget) + 1e-6:
        raise GuardrailViolationError(
            "BUDGET_EXCEEDED",
            (
                f"Order total ₹{grand_total:.2f} (including taxes & fees) exceeds your saved "
                f"budget of ₹{profile.budget}. Remove items, choose lower-priced dishes, "
                "or update your budget in Profile."
            ),
            status_code=422,
            details={"grand_total": grand_total, "budget": profile.budget},
        )
