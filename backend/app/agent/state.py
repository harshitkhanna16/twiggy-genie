"""Persistent multi-turn conversation state & slot memory."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class AgentTurnState:
    active_restaurant_id: str | None = None
    active_restaurant_name: str | None = None
    last_dish_id: str | None = None
    last_dish_name: str | None = None
    last_starter_dish_id: str | None = None
    last_recommended_dishes: list[dict[str, Any]] = field(default_factory=list)
    last_recommended_restaurants: list[dict[str, Any]] = field(default_factory=list)
    pending_confirmation_id: str | None = None
    pending_high_value: bool = False
    pending_clarification: str | None = None
    last_order_id: str | None = None
    last_constraints: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> AgentTurnState:
        if not data:
            return cls()
        return cls(
            active_restaurant_id=data.get("active_restaurant_id"),
            active_restaurant_name=data.get("active_restaurant_name"),
            last_dish_id=data.get("last_dish_id"),
            last_dish_name=data.get("last_dish_name"),
            last_starter_dish_id=data.get("last_starter_dish_id"),
            last_recommended_dishes=list(data.get("last_recommended_dishes") or []),
            last_recommended_restaurants=list(data.get("last_recommended_restaurants") or []),
            pending_confirmation_id=data.get("pending_confirmation_id"),
            pending_high_value=bool(data.get("pending_high_value", False)),
            pending_clarification=data.get("pending_clarification"),
            last_order_id=data.get("last_order_id"),
            last_constraints=dict(data.get("last_constraints") or {}),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "active_restaurant_id": self.active_restaurant_id,
            "active_restaurant_name": self.active_restaurant_name,
            "last_dish_id": self.last_dish_id,
            "last_dish_name": self.last_dish_name,
            "last_starter_dish_id": self.last_starter_dish_id,
            "last_recommended_dishes": self.last_recommended_dishes[:10],
            "last_recommended_restaurants": self.last_recommended_restaurants[:6],
            "pending_confirmation_id": self.pending_confirmation_id,
            "pending_high_value": self.pending_high_value,
            "pending_clarification": self.pending_clarification,
            "last_order_id": self.last_order_id,
            "last_constraints": self.last_constraints,
        }
