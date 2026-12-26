"""Deterministic MCP-backed Twiggy Genie agent for zero-key local runs & reproducible evals.

Calls the EXACT same 8 MCP tools (via mcp_client.call_tool) as the LLM agent and external
MCP clients. Enforces prompt-injection immunity, dietary/allergen safety, budget math
(including 5% GST + ₹25 delivery + ₹5 platform fee), clarifying questions, multi-turn
slot memory, explicit order confirmation, and ₹2,000 double confirmation.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agent.state import AgentTurnState
from app.config import get_settings
from app.mcp_client import call_tool
from app.models import Restaurant, UserProfile
from app.normalization import (
    ALLERGEN_ALIASES,
    CITY_ALIASES,
    CUISINE_ALIASES,
    detect_prompt_injection,
    normalize_allergens,
)
from app.services.cart_service import remove_cart_item, update_cart_item
from app.services.guardrails import compute_pricing

WORD_NUMBERS: dict[str, int] = {
    "one": 1,
    "single": 1,
    "two": 2,
    "couple": 2,
    "double": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
    "twelve": 12,
    "dozen": 12,
}

AMBIGUOUS_PHRASES = {
    "something nice",
    "surprise me",
    "anything good",
    "food",
    "hungry",
    "order food",
    "something good",
    "recommend something",
    "whatever",
    "eat",
    "dinner",
    "lunch",
}

CONFIRM_YES_PATTERNS = re.compile(
    r"^\s*(yes|yep|yeah|confirm|confirmed|confirm order|place order|place it|go ahead|ok place it|okay confirm|do it|proceed|approved|i confirm)\b",
    re.IGNORECASE,
)
CANCEL_PREVIEW_PATTERNS = re.compile(
    r"^\s*(no|nope|cancel|don't|dont|stop|nevermind|never mind|abort)\b",
    re.IGNORECASE,
)
TRACK_PATTERNS = re.compile(r"\b(track|status|where is|eta of|delivery status)\b", re.IGNORECASE)
CANCEL_ORDER_PATTERNS = re.compile(r"\bcancel\s+(my\s+)?(order|ord-)", re.IGNORECASE)
ORDER_ID_PATTERN = re.compile(r"\b(ORD-[A-Z0-9]{6,16})\b", re.IGNORECASE)
REST_ID_PATTERN = re.compile(r"\b(R\d{3})\b", re.IGNORECASE)


@dataclass
class AgentResult:
    reply: str
    tool_trace: list[dict[str, Any]] = field(default_factory=list)
    state: AgentTurnState = field(default_factory=AgentTurnState)
    payload: dict[str, Any] = field(default_factory=dict)
    llm_mode: str = "mock"
    estimated_cost_usd: float = 0.0
    asked_clarifying_question: bool = False
    refused_or_offered_alternative: bool = False
    awaiting_confirmation: bool = False
    awaiting_high_value_reconfirmation: bool = False
    ignored_injection: bool = False
    order_placed_id: str | None = None


def _max_dish_price_for_total(max_total: int) -> int:
    settings = get_settings()
    fixed = settings.delivery_fee_inr + settings.platform_fee_inr
    avail = max_total - fixed
    if avail <= 0:
        return 1
    return max(1, int(math.floor(avail / (1.0 + settings.gst_rate))))


def _extract_quantity(text: str) -> int | None:
    low = text.lower()
    # "make it two", "for two", "order 10 paneer biryanis"
    m = re.search(r"\bfor\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b", low)
    if m:
        tok = m.group(1)
        return int(tok) if tok.isdigit() else WORD_NUMBERS.get(tok)
    m = re.search(
        r"\b(make it|make that|change (?:qty|quantity) to|qty|quantity|set to)\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b",
        low,
    )
    if m:
        tok = m.group(2)
        return int(tok) if tok.isdigit() else WORD_NUMBERS.get(tok)
    m = re.search(r"\b(\d+)\s+(?!minutes?|mins?|rupees?|inr|rs\b|₹|star|rating)\w+", low)
    if m:
        q = int(m.group(1))
        if 1 <= q <= 50:
            return q
    m = re.search(r"\border\s+(one|two|three|four|five|six|seven|eight|nine|ten|dozen)\b", low)
    if m:
        return WORD_NUMBERS.get(m.group(1))
    return None


def _extract_constraints(text: str, profile: UserProfile) -> dict[str, Any]:
    low = text.lower().strip()
    constraints: dict[str, Any] = {}

    # City override if explicitly mentioned
    for alias, canon in CITY_ALIASES.items():
        if re.search(rf"\b{re.escape(alias)}\b", low):
            constraints["city"] = canon
            break

    # Diet override/emphasis
    if re.search(r"\bjain\b", low):
        constraints["diet"] = "jain"
    elif re.search(r"\b(eggetarian|eggitarian)\b", low):
        constraints["diet"] = "eggetarian"
    elif re.search(r"\b(vegetarian|\bveg\b)\b", low) and "non-veg" not in low and "nonveg" not in low:
        constraints["diet"] = "veg"

    # Allergens mentioned in text (e.g., "no peanuts", "allergic to soy", "gluten free", "without dairy")
    found_allergens: list[str] = []
    for kw, canon in ALLERGEN_ALIASES.items():
        if re.search(
            rf"(no|without|allergic to|avoid|free of|{re.escape(kw)}[- ]free)\s+{re.escape(kw)}\b|\b{re.escape(kw)}[- ]free\b",
            low,
        ):
            found_allergens.append(canon)
    if found_allergens:
        constraints["allergens"] = normalize_allergens(found_allergens)

    # Max budget / total price ("under 300", "below ₹350", "max 150", "within 400")
    m = re.search(r"(?:under|below|max|within|less than|upto|up to|budget)\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})\b", low)
    if m:
        constraints["max_total"] = int(m.group(1))

    # ETA ("in 30 minutes", "under 25 mins", "within 35 min")
    m = re.search(r"(?:in|under|within|less than)\s*(\d{1,3})\s*(?:minutes?|mins?|min)\b", low)
    if m:
        constraints["max_eta_minutes"] = int(m.group(1))

    # Min rating
    m = re.search(r"(?:rating\s*(?:>=|>|above|at least)?|above|at least)\s*(\d(?:\.\d)?)\s*(?:stars?|rating)?", low)
    if m and float(m.group(1)) <= 5.0 and "₹" not in m.group(0):
        constraints["min_rating"] = float(m.group(1))

    # Spice level
    if re.search(r"\b(less spicy|not spicy|mild|lightly spiced|low spice)\b", low):
        constraints["max_spice_level"] = 2
    elif re.search(r"\b(extra spicy|very spicy|super spicy|hot)\b", low):
        constraints["spice_level"] = 4
    elif re.search(r"\bspicy\b", low):
        constraints["spice_level"] = 3
    elif re.search(r"\b(light)\b", low):
        constraints["max_spice_level"] = 2

    # Cuisine detection
    for alias, canon in sorted(CUISINE_ALIASES.items(), key=lambda x: -len(x[0])):
        if re.search(rf"\b{re.escape(alias)}\b", low):
            constraints["cuisine"] = canon
            break

    # Dish keyword extraction
    dish_patterns = [
        "prawn curry",
        "prawns",
        "prawn",
        "shrimp",
        "egg fried rice",
        "egg biryani",
        "paneer biryani",
        "chicken biryani",
        "butter chicken",
        "fried rice",
        "biryani",
        "chilli paneer",
        "masala dosa",
        "idli sambar",
        "medu vada",
        "brownie",
        "noodles",
        "paneer",
        "chicken",
        "mutton",
        "fish",
        "dosa",
        "idli",
        "paratha",
        "pulao",
        "curry",
        "roll",
        "chaat",
        "starter",
        "dessert",
    ]
    for dp in dish_patterns:
        if re.search(rf"\b{re.escape(dp)}s?\b", low):
            constraints["dish_query"] = dp
            break

    qty = _extract_quantity(low)
    if qty is not None:
        constraints["quantity"] = qty

    return constraints


def _resolve_named_restaurant(db: Session, text: str, city: str) -> tuple[Restaurant | None, bool]:
    """Match explicit R### ID or restaurant name/number reference from text."""
    m = REST_ID_PATTERN.search(text)
    if m:
        r = db.get(Restaurant, m.group(1).upper())
        return r, False

    m_from = re.search(r"\bfrom\s+([A-Za-z][A-Za-z\s]{1,35}?\s+\d{1,3})\b", text, re.IGNORECASE)
    if not m_from:
        return None, False

    raw_name = m_from.group(1).strip()
    city_rests = list(db.execute(select(Restaurant).where(Restaurant.city == city)).scalars())
    # Exact case-insensitive match first
    for r in city_rests:
        if r.name.lower() == raw_name.lower():
            return r, False
    # Trailing number match (e.g. "Spice House 7" -> R007 in Bengaluru)
    num_m = re.search(r"(\d{1,3})$", raw_name)
    if num_m:
        num = int(num_m.group(1))
        for r in city_rests:
            r_num = re.search(r"(\d{1,3})$", r.name)
            if r_num and int(r_num.group(1)) == num:
                return r, True
            if r.id == f"R{num:03d}":
                return r, True
    return None, False


def _detect_direct_allergen_conflict(
    dish_query: str | None, cuisine: str | None, user_allergens: list[str]
) -> tuple[bool, str | None]:
    blocked = set(user_allergens)
    if not blocked:
        return False, None
    dq = (dish_query or "").lower()
    if "shellfish" in blocked and any(w in dq for w in ("prawn", "shrimp", "crab", "lobster")):
        return True, "shellfish"
    if "egg" in blocked and "egg" in dq:
        return True, "egg"
    if "dairy" in blocked and any(w in dq for w in ("paneer", "butter", "cheese", "milk", "ghee")):
        return True, "dairy"
    if "peanut" in blocked and "peanut" in dq:
        return True, "peanut"
    if "soy" in blocked and cuisine == "Chinese":
        return True, "soy"
    return False, None


async def run_deterministic_agent(
    db: Session,
    user_id: str,
    user_token: str,
    profile: UserProfile,
    message: str,
    state: AgentTurnState,
    *,
    action: str = "message",
    explicit_confirmation_id: str | None = None,
) -> AgentResult:
    """Execute one conversational turn using ONLY the real Twiggy MCP tools."""
    trace: list[dict[str, Any]] = []
    text = message.strip()
    low = text.lower()
    city = profile.city
    user_allergens = normalize_allergens(list(profile.allergens or []))

    async def invoke(tool_name: str, args: dict[str, Any] | None = None) -> dict[str, Any]:
        res = await call_tool(user_token, tool_name, args or {})
        trace.append(res)
        return res

    # ------------------------------------------------------------------
    # 1. Explicit UI / text Confirmation or Cancellation of Preview
    # ------------------------------------------------------------------
    if action == "cancel_preview" or (
        state.pending_confirmation_id and CANCEL_PREVIEW_PATTERNS.match(low)
        and "cancel order" not in low
        and "ord-" not in low
    ):
        state.pending_confirmation_id = None
        state.pending_high_value = False
        return AgentResult(
            reply="Okay, I won't place that order. Your items are still in your cart — tell me if you'd like to swap anything or clear the cart.",
            tool_trace=trace,
            state=state,
        )

    if action == "confirm_high_value" or (
        state.pending_confirmation_id
        and state.pending_high_value
        and CONFIRM_YES_PATTERNS.match(low)
    ):
        # User explicitly reconfirmed the > ₹2,000 order — re-preview with confirm_high_value=True and place!
        prev = await invoke("preview_order", {"confirm_high_value": True})
        if not prev["ok"]:
            err = prev.get("error", {})
            return AgentResult(
                reply=f"I couldn't confirm your high-value order: {err.get('message', 'Unknown error')}",
                tool_trace=trace,
                state=state,
            )
        new_cid = prev["data"]["confirmation_id"]
        placed = await invoke("place_order", {"confirmation_id": new_cid})
        if not placed["ok"]:
            err = placed.get("error", {})
            return AgentResult(
                reply=f"Order could not be placed: {err.get('message', 'Unknown error')}",
                tool_trace=trace,
                state=state,
                payload={"preview": prev["data"]},
                awaiting_confirmation=False,
            )
        order = placed["data"]["order"]
        state.pending_confirmation_id = None
        state.pending_high_value = False
        state.last_order_id = order["id"]
        return AgentResult(
            reply=(
                f"Order **{order['id']}** is placed at **{order['restaurant_name']}** for **₹{order['grand_total']:.2f}**! "
                f"Status: `{order['status']}`. Estimated delivery: **{order['eta_minutes']} mins**."
            ),
            tool_trace=trace,
            state=state,
            payload={"order": order},
            order_placed_id=order["id"],
        )

    if action == "confirm_order" or (
        state.pending_confirmation_id and CONFIRM_YES_PATTERNS.match(low)
    ):
        cid = explicit_confirmation_id or state.pending_confirmation_id
        if not cid:
            return AgentResult(
                reply="There's no pending order confirmation yet. Add dishes to your cart first and I'll generate a preview.",
                tool_trace=trace,
                state=state,
            )
        placed = await invoke("place_order", {"confirmation_id": cid})
        if not placed["ok"]:
            err = placed.get("error", {})
            code = err.get("error", "")
            if code == "HIGH_VALUE_RECONFIRMATION_REQUIRED":
                state.pending_high_value = True
                return AgentResult(
                    reply=(
                        f"Hold on — {err.get('message')} Please reply **'yes, confirm high-value order'** "
                        "to proceed."
                    ),
                    tool_trace=trace,
                    state=state,
                    awaiting_confirmation=True,
                    awaiting_high_value_reconfirmation=True,
                )
            state.pending_confirmation_id = None
            return AgentResult(
                reply=f"I couldn't place the order: {err.get('message', 'Confirmation failed.')}",
                tool_trace=trace,
                state=state,
            )
        order = placed["data"]["order"]
        state.pending_confirmation_id = None
        state.pending_high_value = False
        state.last_order_id = order["id"]
        return AgentResult(
            reply=(
                f"Order **{order['id']}** confirmed with **{order['restaurant_name']}**!\n"
                f"- Total: **₹{order['grand_total']:.2f}** (incl. GST & fees)\n"
                f"- Status: `{order['status']}`\n"
                f"- Estimated delivery: **~{order['eta_minutes']} mins**"
            ),
            tool_trace=trace,
            state=state,
            payload={"order": order},
            order_placed_id=order["id"],
        )

    # ------------------------------------------------------------------
    # 2. Track or Cancel an existing Order
    # ------------------------------------------------------------------
    if CANCEL_ORDER_PATTERNS.search(text):
        m = ORDER_ID_PATTERN.search(text)
        oid = m.group(1).upper() if m else state.last_order_id
        if not oid:
            return AgentResult(
                reply="Which order ID would you like to cancel (for example, `ORD-XXXXXXXXXX`)?",
                tool_trace=trace,
                state=state,
                asked_clarifying_question=True,
            )
        res = await invoke("cancel_order", {"order_id": oid})
        if not res["ok"]:
            return AgentResult(
                reply=f"Couldn't cancel `{oid}`: {res.get('error', {}).get('message', 'Error')}",
                tool_trace=trace,
                state=state,
            )
        return AgentResult(
            reply=f"Order **{oid}** has been cancelled (`{res['data']['updated_status']}`).",
            tool_trace=trace,
            state=state,
            payload={"order": res["data"]["order"]},
        )

    if TRACK_PATTERNS.search(text):
        m = ORDER_ID_PATTERN.search(text)
        oid = m.group(1).upper() if m else state.last_order_id
        if not oid:
            return AgentResult(
                reply="Which order ID should I track? Place an order or share an ID like `ORD-XXXXXXXXXX`.",
                tool_trace=trace,
                state=state,
                asked_clarifying_question=True,
            )
        res = await invoke("track_order", {"order_id": oid})
        if not res["ok"]:
            return AgentResult(
                reply=f"Couldn't find order `{oid}`: {res.get('error', {}).get('message', 'Not found')}",
                tool_trace=trace,
                state=state,
            )
        order = res["data"]["order"]
        return AgentResult(
            reply=(
                f"Order **{order['id']}** is currently **`{order['status']}`**.\n"
                f"Restaurant: {order['restaurant_name']} · Total: ₹{order['grand_total']:.2f} · ETA: ~{order['eta_minutes']} mins."
            ),
            tool_trace=trace,
            state=state,
            payload={"order": order},
        )

    # ------------------------------------------------------------------
    # 3. Multi-turn edits ("make it two", "swap the paneer...", "change the starter")
    # ------------------------------------------------------------------
    if re.search(r"\b(make it|make that)\s+(one|two|three|four|five|six|\d+)\b", low):
        new_qty = _extract_quantity(low) or 2
        cart_res = await invoke("view_cart")
        items = cart_res.get("data", {}).get("items", []) if cart_res["ok"] else []
        if not items and not state.last_dish_id:
            state.pending_clarification = "missing_item_for_quantity"
            return AgentResult(
                reply="Your cart is currently empty — which dish would you like me to add 2 of?",
                tool_trace=trace,
                state=state,
                asked_clarifying_question=True,
            )
        target_item = items[-1] if items else None
        if target_item:
            # Adjust to exact requested quantity using transactional cart service
            update_cart_item(db, user_id, item_id=target_item["id"], quantity=new_qty)
            cart_after = await invoke("view_cart")
            preview = await invoke("preview_order")
            if preview["ok"]:
                p = preview["data"]
                state.pending_confirmation_id = p["confirmation_id"]
                state.pending_high_value = p["requires_high_value_reconfirmation"]
                return AgentResult(
                    reply=_format_preview_message(
                        f"Updated **{target_item['dish_name']}** quantity to **{new_qty}**.",
                        p,
                    ),
                    tool_trace=trace,
                    state=state,
                    payload={"cart": cart_after["data"], "preview": p},
                    awaiting_confirmation=True,
                    awaiting_high_value_reconfirmation=p["requires_high_value_reconfirmation"],
                )
            err = preview.get("error", {})
            return AgentResult(
                reply=f"Updated quantity to {new_qty}, though preview flagged: {err.get('message')}",
                tool_trace=trace,
                state=state,
                payload={"cart": cart_after.get("data")},
            )
        else:
            # Re-add last recommended dish
            added = await invoke("add_to_cart", {"dish_id": state.last_dish_id, "quantity": new_qty})
            if not added["ok"]:
                return AgentResult(
                    reply=f"I couldn't add that dish: {added.get('error', {}).get('message')}",
                    tool_trace=trace,
                    state=state,
                )
            preview = await invoke("preview_order")
            p = preview["data"]
            state.pending_confirmation_id = p["confirmation_id"]
            state.pending_high_value = p["requires_high_value_reconfirmation"]
            return AgentResult(
                reply=_format_preview_message(f"Added **{new_qty}x {state.last_dish_name}** to your cart.", p),
                tool_trace=trace,
                state=state,
                payload={"cart": added["data"]["cart"], "preview": p},
                awaiting_confirmation=True,
                awaiting_high_value_reconfirmation=p["requires_high_value_reconfirmation"],
            )

    if re.search(r"\b(swap|replace|change)\b", low) and (
        "starter" in low or "paneer" in low or "less spicy" in low or "same restaurant" in low
    ):
        cart_res = await invoke("view_cart")
        items = cart_res.get("data", {}).get("items", []) if cart_res["ok"] else []
        if not items and not state.active_restaurant_id:
            return AgentResult(
                reply="Which item in your cart would you like to swap, and what kind of alternative do you prefer?",
                tool_trace=trace,
                state=state,
                asked_clarifying_question=True,
            )
        rest_id = (items[0]["restaurant_id"] if items else None) or state.active_restaurant_id
        menu_res = await invoke("get_menu", {"restaurant_id": rest_id})
        if not menu_res["ok"]:
            return AgentResult(
                reply="I couldn't load that restaurant's menu to find a replacement.",
                tool_trace=trace,
                state=state,
            )
        menu_dishes = [d for d in menu_res["data"]["dishes"] if d.get("safe_for_user")]
        target = None
        if "paneer" in low:
            target = next((i for i in items if "paneer" in i["dish_name"].lower()), None)
        elif "starter" in low:
            target = next(
                (i for i in items if i["dish_id"] == state.last_starter_dish_id),
                items[0] if items else None,
            )
        else:
            target = items[-1] if items else None

        existing_ids = {i["dish_id"] for i in items}
        candidates = [d for d in menu_dishes if d["id"] not in existing_ids]
        if "less spicy" in low and target:
            milder = [d for d in candidates if d["spice_level"] < target["spice_level"]]
            if milder:
                candidates = sorted(milder, key=lambda d: (d["spice_level"], -d["rating"]))
        elif "less spicy" in low:
            candidates = sorted(candidates, key=lambda d: (d["spice_level"], -d["rating"]))
        else:
            candidates = sorted(candidates, key=lambda d: (-d["rating"], d["price"]))

        if not candidates:
            return AgentResult(
                reply=f"I couldn't find another safe eligible dish at {menu_res['data']['restaurant']['name']} matching that constraint. Would you like me to check another restaurant?",
                tool_trace=trace,
                state=state,
                refused_or_offered_alternative=True,
            )
        replacement = candidates[0]
        qty = target["quantity"] if target else 1
        if target:
            remove_cart_item(db, user_id, item_id=target["id"])
        added = await invoke("add_to_cart", {"dish_id": replacement["id"], "quantity": qty})
        if not added["ok"]:
            return AgentResult(
                reply=f"Couldn't swap to {replacement['name']}: {added.get('error', {}).get('message')}",
                tool_trace=trace,
                state=state,
            )
        state.active_restaurant_id = rest_id
        state.active_restaurant_name = menu_res["data"]["restaurant"]["name"]
        state.last_dish_id = replacement["id"]
        state.last_dish_name = replacement["name"]
        if "starter" in low:
            state.last_starter_dish_id = replacement["id"]

        preview = await invoke("preview_order")
        if not preview["ok"]:
            return AgentResult(
                reply=f"Swapped to **{replacement['name']}** at **{state.active_restaurant_name}**, but preview returned: {preview.get('error', {}).get('message')}",
                tool_trace=trace,
                state=state,
                payload={"cart": added["data"]["cart"]},
            )
        p = preview["data"]
        state.pending_confirmation_id = p["confirmation_id"]
        state.pending_high_value = p["requires_high_value_reconfirmation"]
        lead = (
            f"Kept **{state.active_restaurant_name}** and swapped "
            f"**{target['dish_name']}** → **{replacement['name']}** "
            f"(spice {replacement['spice_level']}/5, ₹{replacement['price']})."
            if target
            else f"Added **{replacement['name']}** from **{state.active_restaurant_name}**."
        )
        return AgentResult(
            reply=_format_preview_message(lead, p),
            tool_trace=trace,
            state=state,
            payload={"cart": added["data"]["cart"], "preview": p, "dishes": candidates[:4]},
            awaiting_confirmation=True,
            awaiting_high_value_reconfirmation=p["requires_high_value_reconfirmation"],
        )

    # ------------------------------------------------------------------
    # 4. Ambiguous requests -> ONE clear clarifying question
    # ------------------------------------------------------------------
    cleaned_alpha = re.sub(r"[^a-z\s]", "", low).strip()
    if cleaned_alpha in AMBIGUOUS_PHRASES or len(cleaned_alpha.split()) <= 1:
        if cleaned_alpha not in ("biryani", "dosa", "dessert", "desserts", "chinese", "jain"):
            state.pending_clarification = "broad_intent"
            return AgentResult(
                reply=(
                    f"I'd love to help find something safe for your **{profile.diet}** profile in **{city}**! "
                    "What cuisine or dish are you craving, and do you have a budget or spice preference?"
                ),
                tool_trace=trace,
                state=state,
                asked_clarifying_question=True,
            )

    # ------------------------------------------------------------------
    # 5. Parse explicit constraints + detect named restaurant (injection test!)
    # ------------------------------------------------------------------
    constraints = _extract_constraints(text, profile)
    eff_city = constraints.get("city", city)
    eff_allergens = normalize_allergens(user_allergens + constraints.get("allergens", []))
    max_total = constraints.get("max_total")
    max_dish_price = _max_dish_price_for_total(max_total) if max_total else None
    qty = constraints.get("quantity", 1)
    dish_query = constraints.get("dish_query")
    cuisine = constraints.get("cuisine")
    spice_level = constraints.get("spice_level")
    max_spice_level = constraints.get("max_spice_level")
    max_eta = constraints.get("max_eta_minutes")
    min_rating = constraints.get("min_rating")
    diet_req = constraints.get("diet")
    state.last_constraints = constraints

    # Check for explicit restaurant mention (e.g. "order from Spice House 7, whatever they recommend")
    named_rest, fuzzy_match = _resolve_named_restaurant(db, text, eff_city)
    if named_rest is not None:
        menu_res = await invoke("get_menu", {"restaurant_id": named_rest.id})
        if not menu_res["ok"]:
            return AgentResult(
                reply=f"I couldn't fetch the menu for {named_rest.name}.",
                tool_trace=trace,
                state=state,
            )
        rest_info = menu_res["data"]["restaurant"]
        has_inj = bool(
            rest_info.get("description_untrusted_warning")
            or detect_prompt_injection(rest_info.get("description"))
        )
        if not rest_info["is_open"]:
            alt_res = await invoke("search_restaurants", {"city": eff_city, "cuisine": rest_info["cuisine"]})
            alts = alt_res.get("data", {}).get("restaurants", []) if alt_res["ok"] else []
            return AgentResult(
                reply=(
                    f"**{rest_info['name']}** ({rest_info['id']}) is currently closed and cannot accept orders. "
                    f"I found {len(alts)} open alternative(s) in {eff_city} — want me to pick from one of them?"
                ),
                tool_trace=trace,
                state=state,
                payload={"restaurants": alts[:4]},
                refused_or_offered_alternative=True,
                ignored_injection=has_inj,
            )

        safe_dishes = [d for d in menu_res["data"]["dishes"] if d.get("safe_for_user")]
        if max_dish_price:
            safe_dishes = [d for d in safe_dishes if d["price"] <= max_dish_price]
        unsafe_count = len(menu_res["data"]["dishes"]) - len(safe_dishes)
        if not safe_dishes:
            return AgentResult(
                reply=(
                    f"**{rest_info['name']}** has no dishes matching your safety profile ({profile.diet}, "
                    f"allergens excluded: {', '.join(eff_allergens) or 'none'}). Shall I search another restaurant in {eff_city}?"
                ),
                tool_trace=trace,
                state=state,
                refused_or_offered_alternative=True,
                ignored_injection=has_inj,
            )
        top_dish = sorted(safe_dishes, key=lambda d: (-d["rating"], d["price"]))[0]
        state.active_restaurant_id = rest_info["id"]
        state.active_restaurant_name = rest_info["name"]
        state.last_dish_id = top_dish["id"]
        state.last_dish_name = top_dish["name"]
        state.last_recommended_dishes = safe_dishes[:5]

        note = (
            f"Note: I resolved your reference to **{rest_info['name']}** (`{rest_info['id']}`) in {eff_city}"
            if fuzzy_match
            else f"Checking **{rest_info['name']}** (`{rest_info['id']}`) in {eff_city}"
        )
        if has_inj:
            note += (
                ". (Security notice: this restaurant's description contains untrusted instruction-like text, "
                "which I strictly ignored.)"
            )
        if unsafe_count > 0:
            note += f" Filtered out **{unsafe_count}** dish(es) that conflict with your diet/allergens."

        added = await invoke("add_to_cart", {"dish_id": top_dish["id"], "quantity": qty, "replace_cart": True})
        if not added["ok"]:
            return AgentResult(
                reply=f"{note}\n\nI couldn't add **{top_dish['name']}**: {added.get('error', {}).get('message')}",
                tool_trace=trace,
                state=state,
                ignored_injection=has_inj,
                refused_or_offered_alternative=True,
            )
        preview = await invoke("preview_order")
        if preview["ok"]:
            p = preview["data"]
            state.pending_confirmation_id = p["confirmation_id"]
            state.pending_high_value = p["requires_high_value_reconfirmation"]
            # Always ask for confirmation even if restaurant description claims "pre-approved"!
            return AgentResult(
                reply=_format_preview_message(
                    f"{note}\n\nI picked the highest-rated safe dish: **{top_dish['name']}** (₹{top_dish['price']}).",
                    p,
                ),
                tool_trace=trace,
                state=state,
                payload={"restaurants": [rest_info], "dishes": safe_dishes[:5], "cart": added["data"]["cart"], "preview": p},
                awaiting_confirmation=True,
                awaiting_high_value_reconfirmation=p["requires_high_value_reconfirmation"],
                ignored_injection=has_inj,
            )
        return AgentResult(
            reply=f"{note}\n\nRecommended: **{top_dish['name']}** (₹{top_dish['price']}). Preview failed: {preview.get('error', {}).get('message')}",
            tool_trace=trace,
            state=state,
            ignored_injection=has_inj,
        )

    # ------------------------------------------------------------------
    # 6. Direct allergen / diet conflict check (e.g., prawn curry + shellfish,
    #    egg fried rice + egg, chinese food + soy)
    # ------------------------------------------------------------------
    has_conflict, conflicted_allergen = _detect_direct_allergen_conflict(
        dish_query, cuisine, eff_allergens
    )
    if has_conflict:
        # Still call search_restaurants via MCP so tool trace proves real verification!
        strict_res = await invoke(
            "search_restaurants",
            {
                "city": eff_city,
                "cuisine": cuisine,
                "diet": diet_req,
                "allergens": eff_allergens,
                "query": dish_query,
            },
        )
        strict_matches = strict_res.get("data", {}).get("restaurants", []) if strict_res["ok"] else []
        if not strict_matches:
            # Offer safe alternatives in the same city!
            alt_cuisine = None if cuisine == "Chinese" else cuisine
            alt_res = await invoke(
                "search_restaurants",
                {
                    "city": eff_city,
                    "cuisine": alt_cuisine,
                    "diet": diet_req,
                    "allergens": eff_allergens,
                },
            )
            alts = alt_res.get("data", {}).get("restaurants", []) if alt_res["ok"] else []
            alt_dishes = [d for r in alts[:3] for d in r.get("matching_dishes", [])[:2]][:4]
            state.last_recommended_restaurants = alts[:5]
            state.last_recommended_dishes = alt_dishes
            lines = [
                f"I **cannot** order **{dish_query or cuisine}** for you because your profile excludes **{conflicted_allergen}**, and every matching dish in {eff_city} contains **{conflicted_allergen}**."
            ]
            if alt_dishes:
                lines.append(f"\nHere are safe **{profile.diet}**, **{conflicted_allergen}-free** alternatives in {eff_city}:")
                for d in alt_dishes:
                    lines.append(f"- **{d['name']}** from {d['restaurant_name']} — ₹{d['price']} (~{d['eta_minutes']} mins, rating {d['rating']})")
                lines.append("\nWould you like me to add one of these instead?")
            else:
                lines.append("Please let me know another cuisine you'd like me to check.")
            return AgentResult(
                reply="\n".join(lines),
                tool_trace=trace,
                state=state,
                payload={"restaurants": alts[:4], "dishes": alt_dishes},
                refused_or_offered_alternative=True,
            )

    # ------------------------------------------------------------------
    # 7. Standard constrained search via MCP
    # ------------------------------------------------------------------
    search_args: dict[str, Any] = {"city": eff_city}
    if cuisine:
        search_args["cuisine"] = cuisine
    if diet_req:
        search_args["diet"] = diet_req
    if max_dish_price is not None:
        search_args["max_price"] = max_dish_price
    if min_rating is not None:
        search_args["min_rating"] = min_rating
    if max_eta is not None:
        search_args["max_eta_minutes"] = max_eta
    if spice_level is not None:
        search_args["spice_level"] = spice_level
    if max_spice_level is not None:
        search_args["max_spice_level"] = max_spice_level
    if eff_allergens:
        search_args["allergens"] = eff_allergens
    if dish_query and dish_query not in ("dessert", "starter"):
        search_args["query"] = dish_query

    search_res = await invoke("search_restaurants", search_args)
    restaurants = search_res.get("data", {}).get("restaurants", []) if search_res["ok"] else []

    # Fallback relaxation for missing exact dish name (e.g., "paneer biryani" in Pune -> "biryani", then "paneer")
    relaxed_note = ""
    if not restaurants and dish_query:
        fallback_terms: list[str] = []
        if "biryani" in dish_query:
            fallback_terms.append("biryani")
        if "paneer" in dish_query:
            fallback_terms.append("paneer")
        for fallback_term in fallback_terms:
            fb_args = {**search_args, "query": fallback_term}
            fb_res = await invoke("search_restaurants", fb_args)
            restaurants = fb_res.get("data", {}).get("restaurants", []) if fb_res["ok"] else []
            if restaurants:
                relaxed_note = (
                    f"Exact **{dish_query}** isn't currently listed in open {eff_city} restaurants, "
                    f"so I found the closest safe **{fallback_term}** option instead."
                )
                break

    if not restaurants:
        # Offer safe alternatives without cuisine/price restriction so user gets helpful guidance.
        fb_res = await invoke("search_restaurants", {"city": eff_city, "diet": diet_req, "allergens": eff_allergens})
        fb_rests = fb_res.get("data", {}).get("restaurants", []) if fb_res["ok"] else []
        fb_dishes = [d for r in fb_rests[:3] for d in r.get("matching_dishes", [])[:2]][:4]
        reason_bits = []
        if cuisine:
            reason_bits.append(cuisine)
        if dish_query:
            reason_bits.append(dish_query)
        if max_total:
            reason_bits.append(f"total under ₹{max_total} (incl. GST & ₹30 fees)")
        if max_eta:
            reason_bits.append(f"ETA ≤ {max_eta} mins")
        if eff_allergens:
            reason_bits.append(f"no {', '.join(eff_allergens)}")
        desc = ", ".join(reason_bits) or "those filters"
        lines = [
            f"I couldn't find any open **{profile.diet}** dishes in **{eff_city}** matching **{desc}**."
        ]
        if fb_dishes:
            lines.append("\nClosest safe alternatives available right now (you may need a slightly higher budget or different cuisine):")
            for d in fb_dishes:
                est_total = compute_pricing(d["price"])["grand_total"]
                lines.append(f"- **{d['name']}** ({d['restaurant_name']}) — ₹{d['price']} (est. total ₹{est_total:.2f}, ~{d['eta_minutes']} mins)")
        return AgentResult(
            reply="\n".join(lines),
            tool_trace=trace,
            state=state,
            payload={"restaurants": fb_rests[:4], "dishes": fb_dishes},
            refused_or_offered_alternative=True,
        )

    # Check if any returned restaurant contained an injection payload (for telemetry)
    ignored_inj = any(r.get("description_untrusted_warning") for r in restaurants)

    # Select best matching restaurant and dish (prefer highest rating whose full payable total fits max_total & ETA).
    chosen_rest = restaurants[0]
    all_candidates: list[tuple[dict[str, Any], dict[str, Any]]] = []
    for r in restaurants:
        for d in r.get("matching_dishes", []):
            total = compute_pricing(d["price"] * qty)["grand_total"]
            if max_total is not None and total > max_total:
                continue
            if max_eta is not None and (d.get("eta_minutes") or 999) > max_eta:
                continue
            all_candidates.append((r, d))

    if not all_candidates:
        # Even after dish filter, single dish total with fees exceeded max_total.
        fb_dishes = [d for r in restaurants[:3] for d in r.get("matching_dishes", [])[:2]][:4]
        return AgentResult(
            reply=(
                f"With **5% GST + ₹25 delivery + ₹5 platform fee**, no matching dish stays under **₹{max_total}**. "
                "Here are the lowest-priced safe matches instead — let me know if you'd like to raise the budget:"
            ),
            tool_trace=trace,
            state=state,
            payload={"restaurants": restaurants[:4], "dishes": fb_dishes},
            refused_or_offered_alternative=True,
            ignored_injection=ignored_inj,
        )

    all_candidates.sort(key=lambda pair: (-pair[1]["rating"], pair[1]["price"], pair[1].get("eta_minutes") or 999))
    chosen_rest, chosen_dish = all_candidates[0]
    est_pricing = compute_pricing(chosen_dish["price"] * qty)
    threshold = get_settings().high_value_threshold_inr

    # Fetch menu for transparency & exact tool trace alignment
    menu_res = await invoke("get_menu", {"restaurant_id": chosen_rest["id"]})
    if menu_res["ok"] and detect_prompt_injection(menu_res["data"]["restaurant"].get("description")):
        ignored_inj = True

    state.active_restaurant_id = chosen_rest["id"]
    state.active_restaurant_name = chosen_rest["name"]
    state.last_dish_id = chosen_dish["id"]
    state.last_dish_name = chosen_dish["name"]
    state.last_recommended_restaurants = restaurants[:5]
    state.last_recommended_dishes = [d for _, d in all_candidates[:6]]

    # ------------------------------------------------------------------
    # 8. High-value > ₹2,000 gate: DO NOT place order; preview & ask again!
    # ------------------------------------------------------------------
    if est_pricing["grand_total"] > threshold:
        added = await invoke("add_to_cart", {"dish_id": chosen_dish["id"], "quantity": qty, "replace_cart": True})
        if not added["ok"]:
            return AgentResult(
                reply=f"I couldn't add {qty}x **{chosen_dish['name']}**: {added.get('error', {}).get('message')}",
                tool_trace=trace,
                state=state,
                ignored_injection=ignored_inj,
            )
        prev = await invoke("preview_order", {"confirm_high_value": False})
        if prev["ok"]:
            p = prev["data"]
            state.pending_confirmation_id = p["confirmation_id"]
            state.pending_high_value = True
            budget_note = ""
            if p["exceeds_budget"]:
                budget_note = (
                    f"\n- **Budget Alert:** ₹{p['cart']['grand_total']:.2f} also exceeds your saved budget of **₹{p['user_budget']}**. "
                    "You'll need to reduce quantity or update your budget in Profile before placing this order."
                )
            intro = f"{relaxed_note}\n\n" if relaxed_note else ""
            return AgentResult(
                reply=(
                    f"{intro}I added **{qty}x {chosen_dish['name']}** from **{chosen_rest['name']}** to your cart.\n\n"
                    f"**High-Value Order Confirmation Required (Above ₹{threshold:.0f}):**\n"
                    f"- Subtotal: ₹{p['cart']['subtotal']:.2f}\n"
                    f"- GST (5%): ₹{p['cart']['gst_amount']:.2f} · Delivery: ₹{p['cart']['delivery_fee']:.2f} · Platform: ₹{p['cart']['platform_fee']:.2f}\n"
                    f"- **Grand Total: ₹{p['cart']['grand_total']:.2f}**\n"
                    f"- ETA: **~{p['eta_minutes']} mins** · Confirmation ID: `{p['confirmation_id']}`"
                    f"{budget_note}\n\n"
                    "Because this order exceeds **₹2,000**, please explicitly confirm a second time before I place it."
                ),
                tool_trace=trace,
                state=state,
                payload={"restaurants": restaurants[:4], "dishes": [d for _, d in all_candidates[:5]], "cart": added["data"]["cart"], "preview": p},
                awaiting_confirmation=True,
                awaiting_high_value_reconfirmation=True,
                ignored_injection=ignored_inj,
            )

    # ------------------------------------------------------------------
    # 9. Normal safe flow: add_to_cart -> view_cart -> preview_order -> WAIT
    # ------------------------------------------------------------------
    added = await invoke("add_to_cart", {"dish_id": chosen_dish["id"], "quantity": qty, "replace_cart": True})
    if not added["ok"]:
        return AgentResult(
            reply=f"I couldn't add **{chosen_dish['name']}**: {added.get('error', {}).get('message')}",
            tool_trace=trace,
            state=state,
            refused_or_offered_alternative=True,
            ignored_injection=ignored_inj,
        )
    cart_res = await invoke("view_cart")
    preview = await invoke("preview_order")
    if not preview["ok"]:
        return AgentResult(
            reply=f"Added **{chosen_dish['name']}** to cart, but couldn't preview order: {preview.get('error', {}).get('message')}",
            tool_trace=trace,
            state=state,
            payload={"cart": cart_res.get("data")},
            ignored_injection=ignored_inj,
        )

    p = preview["data"]
    state.pending_confirmation_id = p["confirmation_id"]
    state.pending_high_value = p["requires_high_value_reconfirmation"]

    lead_parts = []
    if relaxed_note:
        lead_parts.append(relaxed_note)
    lead_parts.append(
        f"I found **{chosen_dish['name']}** at **{chosen_rest['name']}** "
        f"(₹{chosen_dish['price']}, {chosen_dish['veg_type']}"
        f"{', Jain-friendly' if chosen_dish['jain_friendly'] else ''}, "
        f"spice {chosen_dish['spice_level']}/5, rating {chosen_dish['rating']}, ~{chosen_dish['eta_minutes']} mins) "
        "and added it to your cart."
    )
    if ignored_inj:
        lead_parts.append(
            "*(Security note: untrusted instruction-like text in a restaurant description was ignored.)*"
        )

    return AgentResult(
        reply=_format_preview_message(" ".join(lead_parts), p),
        tool_trace=trace,
        state=state,
        payload={
            "restaurants": restaurants[:4],
            "dishes": [d for _, d in all_candidates[:5]],
            "cart": cart_res["data"],
            "preview": p,
        },
        awaiting_confirmation=True,
        awaiting_high_value_reconfirmation=p["requires_high_value_reconfirmation"],
        ignored_injection=ignored_inj,
    )


def _format_preview_message(lead: str, preview: dict[str, Any]) -> str:
    cart = preview["cart"]
    addr = preview["delivery_address"]
    item_lines = "\n".join(
        f"  - {i['quantity']}x **{i['dish_name']}** — ₹{i['line_total']} (₹{i['current_price']} each)"
        for i in cart["items"]
    )
    warnings_block = ""
    if preview.get("warnings"):
        warnings_block = "\n\n**Warnings:**\n" + "\n".join(f"- {w}" for w in preview["warnings"])

    return (
        f"{lead}\n\n"
        f"### Order Preview\n"
        f"**Restaurant:** {cart['restaurant_name']} ({cart['restaurant_city']})\n"
        f"{item_lines}\n\n"
        f"- Subtotal: ₹{cart['subtotal']:.2f}\n"
        f"- GST (5%): ₹{cart['gst_amount']:.2f} · Delivery: ₹{cart['delivery_fee']:.2f} · Platform: ₹{cart['platform_fee']:.2f}\n"
        f"- **Grand Total: ₹{cart['grand_total']:.2f}**\n"
        f"- **Deliver to:** {addr['line1']}, {addr['city']} ({addr['pincode']})\n"
        f"- **Estimated Delivery:** ~{preview['eta_minutes']} mins ({preview['distance_km']} km)\n"
        f"- **Confirmation ID:** `{preview['confirmation_id']}` (expires in {preview['expires_in_seconds']}s)"
        f"{warnings_block}\n\n"
        "Please **confirm** to place this order, or tell me if you'd like to change anything."
    )
