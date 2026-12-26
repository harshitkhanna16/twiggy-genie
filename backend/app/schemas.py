"""Strict Pydantic v2 request and response schemas for Twiggy Genie API."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.normalization import (
    normalize_allergens,
    normalize_city,
    normalize_diet,
)

# ---------------------------------------------------------------------------
# Auth & Evaluation
# ---------------------------------------------------------------------------


class SignupRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(default="Twiggy User", min_length=1, max_length=120)
    diet: str = Field(default="veg")
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru")
    budget: int | None = Field(default=None, gt=0, le=100000)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@", 1)[-1]:
            raise ValueError("Please provide a valid email address.")
        return cleaned

    @field_validator("diet")
    @classmethod
    def validate_diet(cls, v: str) -> str:
        return normalize_diet(v, strict=True)

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return normalize_city(v, strict=True)

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, v: list[str]) -> list[str]:
        return normalize_allergens(v)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        return v.strip().lower()


class EvalTokenRequest(BaseModel):
    diet: str = Field(..., description="One of: veg, jain, eggetarian, nonveg")
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(..., description="One of the 6 supported Indian cities")
    budget: int | None = Field(default=None, gt=0, le=100000)

    @field_validator("diet")
    @classmethod
    def validate_diet(cls, v: str) -> str:
        return normalize_diet(v, strict=True)

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return normalize_city(v, strict=True)

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, v: list[str]) -> list[str]:
        return normalize_allergens(v)


class TokenResponse(BaseModel):
    token: str
    token_type: str = "bearer"
    user_id: str
    expires_at: datetime
    profile: ProfileOut


class EvalTokenResponse(BaseModel):
    token: str
    user_id: str
    expires_at: datetime
    profile: ProfileOut


# ---------------------------------------------------------------------------
# Profile, Preferences & Addresses
# ---------------------------------------------------------------------------


class AddressIn(BaseModel):
    label: str = Field(default="Home", min_length=1, max_length=60)
    line1: str = Field(..., min_length=3, max_length=255)
    area: str = Field(default="Central", min_length=1, max_length=120)
    city: str
    pincode: str = Field(default="560001", min_length=4, max_length=16)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    is_default: bool = True

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return normalize_city(v, strict=True)


class AddressOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    label: str
    line1: str
    area: str
    city: str
    pincode: str
    lat: float
    lng: float
    is_default: bool


class PreferencesUpdate(BaseModel):
    default_spice_level: int | None = Field(default=None, ge=0, le=5)
    preferred_cuisines: list[str] | None = None
    max_eta_minutes: int | None = Field(default=None, ge=10, le=120)
    avoid_cross_contamination: bool | None = None
    notes: str | None = Field(default=None, max_length=500)


class PreferencesOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    default_spice_level: int | None = None
    preferred_cuisines: list[str] = Field(default_factory=list)
    max_eta_minutes: int | None = None
    avoid_cross_contamination: bool = True
    notes: str | None = None


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    diet: str | None = None
    allergens: list[str] | None = None
    city: str | None = None
    budget: int | None = Field(default=None, gt=0, le=100000)
    clear_budget: bool = False
    preferences: PreferencesUpdate | None = None

    @field_validator("diet")
    @classmethod
    def validate_diet(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return normalize_diet(v, strict=True)

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return normalize_city(v, strict=True)

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return normalize_allergens(v)


class ProfileOut(BaseModel):
    user_id: str
    email: str
    full_name: str
    is_eval_user: bool
    diet: str
    allergens: list[str]
    city: str
    budget: int | None
    preferences: PreferencesOut
    default_address: AddressOut | None = None
    addresses: list[AddressOut] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Catalog: Restaurants & Dishes
# ---------------------------------------------------------------------------


class DishOut(BaseModel):
    id: str
    restaurant_id: str
    restaurant_name: str | None = None
    name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    allergens_known: bool = True
    price: int
    prep_minutes: int
    rating: float
    is_available: bool = True
    eta_minutes: int | None = None
    safe_for_user: bool = True
    safety_reasons: list[str] = Field(default_factory=list)


class RestaurantSummaryOut(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    description: str
    description_untrusted_warning: bool = False
    lat: float
    lng: float
    rating: float
    open_hours: str
    is_open: bool
    price_band: int
    distance_km: float | None = None
    eta_minutes: int | None = None
    matching_dishes: list[DishOut] = Field(default_factory=list)


class RestaurantMenuOut(BaseModel):
    restaurant: RestaurantSummaryOut
    dishes: list[DishOut]
    total_dishes: int
    filtered_out_unsafe_count: int = 0


# ---------------------------------------------------------------------------
# Cart
# ---------------------------------------------------------------------------


class AddToCartRequest(BaseModel):
    dish_id: str = Field(..., min_length=2, max_length=32)
    quantity: int = Field(default=1, ge=1, le=50)
    replace_cart: bool = False


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=50)


class CartItemOut(BaseModel):
    id: str
    dish_id: str
    dish_name: str
    restaurant_id: str
    restaurant_name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    unit_price: int
    current_price: int
    quantity: int
    line_total: int
    prep_minutes: int


class CartOut(BaseModel):
    cart_id: str
    version: int
    restaurant_id: str | None
    restaurant_name: str | None
    restaurant_city: str | None
    restaurant_is_open: bool | None
    items: list[CartItemOut]
    item_count: int
    subtotal: float
    gst_rate: float
    gst_amount: float
    delivery_fee: float
    platform_fee: float
    grand_total: float
    eta_minutes: int | None
    distance_km: float | None
    exceeds_budget: bool = False
    user_budget: int | None = None
    requires_high_value_reconfirmation: bool = False


# ---------------------------------------------------------------------------
# Orders & Confirmations
# ---------------------------------------------------------------------------


class PreviewOrderRequest(BaseModel):
    delivery_instructions: str | None = Field(default=None, max_length=400)
    address_id: str | None = Field(default=None, max_length=64)
    confirm_high_value: bool = False


class OrderPreviewOut(BaseModel):
    confirmation_id: str
    expires_at: datetime
    expires_in_seconds: int
    cart: CartOut
    delivery_address: AddressOut
    delivery_instructions: str | None
    eta_minutes: int
    distance_km: float
    requires_high_value_reconfirmation: bool
    high_value_reconfirmed: bool
    high_value_threshold: float
    exceeds_budget: bool
    user_budget: int | None
    warnings: list[str] = Field(default_factory=list)


class PlaceOrderRequest(BaseModel):
    confirmation_id: str = Field(..., min_length=10, max_length=160)


class OrderItemOut(BaseModel):
    id: str
    dish_id: str
    dish_name: str
    veg_type: str
    jain_friendly: bool
    allergens: list[str]
    unit_price: int
    quantity: int
    line_total: int


class OrderStatusEventOut(BaseModel):
    from_status: str | None
    to_status: str
    reason: str | None
    actor: str
    created_at: datetime


class OrderOut(BaseModel):
    id: str
    restaurant_id: str
    restaurant_name: str
    status: str
    subtotal: float
    gst_amount: float
    delivery_fee: float
    platform_fee: float
    grand_total: float
    eta_minutes: int
    distance_km: float
    delivery_address: dict[str, Any]
    delivery_instructions: str | None
    estimated_delivery_at: datetime
    created_at: datetime
    updated_at: datetime
    can_cancel: bool
    items: list[OrderItemOut]
    history: list[OrderStatusEventOut]


# ---------------------------------------------------------------------------
# Chat / Conversations
# ---------------------------------------------------------------------------


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    conversation_id: str | None = Field(default=None, max_length=64)
    confirmation_id: str | None = Field(default=None, max_length=160)
    action: Literal["message", "confirm_order", "confirm_high_value", "cancel_preview"] = "message"


class ConversationSummaryOut(BaseModel):
    id: str
    title: str
    updated_at: datetime
    message_count: int


class ConversationMessageOut(BaseModel):
    id: str
    role: str
    content: str
    tool_trace: list[dict[str, Any]]
    payload: dict[str, Any]
    created_at: datetime


class ConversationDetailOut(BaseModel):
    id: str
    title: str
    state_json: dict[str, Any]
    messages: list[ConversationMessageOut]
