"""Authentication, eval token provisioning, profile, preferences, and address services."""

from __future__ import annotations

import secrets
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Address, Cart, User, UserPreference, UserProfile
from app.normalization import CITY_DEFAULT_COORDS, normalize_allergens, normalize_city, normalize_diet
from app.schemas import (
    AddressIn,
    AddressOut,
    EvalTokenRequest,
    LoginRequest,
    PreferencesOut,
    ProfileOut,
    ProfileUpdate,
    SignupRequest,
)
from app.security import create_access_token, hash_password, verify_password
from app.services.guardrails import GuardrailViolationError


def _new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:16]}"


def _create_default_address(db: Session, user_id: str, city: str) -> Address:
    canonical_city = normalize_city(city, strict=True)
    lat, lng, area_line, pincode = CITY_DEFAULT_COORDS[canonical_city]
    addr = Address(
        id=_new_id("addr"),
        user_id=user_id,
        label="Home",
        line1=f"{area_line}, {canonical_city}",
        area=area_line,
        city=canonical_city,
        pincode=pincode,
        lat=lat,
        lng=lng,
        is_default=True,
    )
    db.add(addr)
    return addr


def build_profile_out(db: Session, user: User) -> ProfileOut:
    profile = user.profile or db.execute(
        select(UserProfile).where(UserProfile.user_id == user.id)
    ).scalar_one_or_none()
    if profile is None:
        profile = UserProfile(
            user_id=user.id, diet="veg", allergens=[], city="Bengaluru", budget=None
        )
        db.add(profile)
        db.flush()

    prefs = user.preferences or db.execute(
        select(UserPreference).where(UserPreference.user_id == user.id)
    ).scalar_one_or_none()
    if prefs is None:
        prefs = UserPreference(user_id=user.id, preferred_cuisines=[], avoid_cross_contamination=True)
        db.add(prefs)
        db.flush()

    addresses = list(
        db.execute(
            select(Address)
            .where(Address.user_id == user.id)
            .order_by(Address.is_default.desc(), Address.created_at.asc())
        ).scalars()
    )
    if not addresses:
        default_addr = _create_default_address(db, user.id, profile.city)
        db.flush()
        addresses = [default_addr]

    default_addr = next((a for a in addresses if a.is_default), addresses[0] if addresses else None)

    return ProfileOut(
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        is_eval_user=user.is_eval_user,
        diet=profile.diet,
        allergens=list(profile.allergens or []),
        city=profile.city,
        budget=profile.budget,
        preferences=PreferencesOut(
            default_spice_level=prefs.default_spice_level,
            preferred_cuisines=list(prefs.preferred_cuisines or []),
            max_eta_minutes=prefs.max_eta_minutes,
            avoid_cross_contamination=prefs.avoid_cross_contamination,
            notes=prefs.notes,
        ),
        default_address=AddressOut.model_validate(default_addr) if default_addr else None,
        addresses=[AddressOut.model_validate(a) for a in addresses],
    )


def _provision_user(
    db: Session,
    *,
    email: str,
    password: str,
    full_name: str,
    diet: str,
    allergens: list[str],
    city: str,
    budget: int | None,
    is_eval_user: bool,
) -> User:
    user_id = _new_id("usr")
    canonical_city = normalize_city(city, strict=True)
    canonical_diet = normalize_diet(diet, strict=True)
    canonical_allergens = normalize_allergens(allergens)

    user = User(
        id=user_id,
        email=email,
        password_hash=hash_password(password),
        full_name=full_name,
        is_eval_user=is_eval_user,
    )
    db.add(user)
    db.flush()

    db.add(
        UserProfile(
            user_id=user_id,
            diet=canonical_diet,
            allergens=canonical_allergens,
            city=canonical_city,
            budget=budget,
        )
    )
    db.add(
        UserPreference(
            user_id=user_id,
            preferred_cuisines=[],
            avoid_cross_contamination=True,
        )
    )
    db.add(Cart(id=_new_id("cart"), user_id=user_id, version=1))
    _create_default_address(db, user_id, canonical_city)
    db.commit()
    db.refresh(user)
    return user


def signup_user(db: Session, req: SignupRequest) -> tuple[str, object, ProfileOut]:
    existing = db.execute(select(User).where(User.email == req.email)).scalar_one_or_none()
    if existing:
        raise GuardrailViolationError(
            "EMAIL_EXISTS",
            "An account with this email already exists.",
            status_code=409,
        )
    user = _provision_user(
        db,
        email=req.email,
        password=req.password,
        full_name=req.full_name,
        diet=req.diet,
        allergens=req.allergens,
        city=req.city,
        budget=req.budget,
        is_eval_user=False,
    )
    token, expires_at = create_access_token(user.id, token_type="access")
    profile_out = build_profile_out(db, user)
    return token, expires_at, profile_out


def login_user(db: Session, req: LoginRequest) -> tuple[str, object, ProfileOut]:
    user = db.execute(select(User).where(User.email == req.email)).scalar_one_or_none()
    if not user or not user.is_active or not verify_password(req.password, user.password_hash):
        raise GuardrailViolationError(
            "INVALID_CREDENTIALS",
            "Invalid email or password.",
            status_code=401,
        )
    token, expires_at = create_access_token(user.id, token_type="access")
    profile_out = build_profile_out(db, user)
    return token, expires_at, profile_out


def create_eval_session(db: Session, req: EvalTokenRequest) -> tuple[str, object, ProfileOut]:
    """Always creates a fresh isolated user for every valid POST /api/eval/token request."""
    unique_slug = secrets.token_hex(8)
    user = _provision_user(
        db,
        email=f"eval-{unique_slug}@twiggy.local",
        password=secrets.token_urlsafe(24),
        full_name=f"Eval User ({req.city}, {req.diet})",
        diet=req.diet,
        allergens=req.allergens,
        city=req.city,
        budget=req.budget,
        is_eval_user=True,
    )
    token, expires_at = create_access_token(user.id, token_type="eval")
    profile_out = build_profile_out(db, user)
    return token, expires_at, profile_out


def get_user_profile_record(db: Session, user_id: str) -> UserProfile:
    profile = db.execute(
        select(UserProfile).where(UserProfile.user_id == user_id)
    ).scalar_one_or_none()
    if not profile:
        profile = UserProfile(
            user_id=user_id, diet="veg", allergens=[], city="Bengaluru", budget=None
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def get_default_address(db: Session, user_id: str, fallback_city: str) -> Address:
    addr = db.execute(
        select(Address)
        .where(Address.user_id == user_id)
        .order_by(Address.is_default.desc(), Address.created_at.asc())
    ).scalars().first()
    if addr is None:
        addr = _create_default_address(db, user_id, fallback_city)
        db.commit()
        db.refresh(addr)
    return addr


def update_profile(db: Session, user: User, payload: ProfileUpdate) -> ProfileOut:
    profile = get_user_profile_record(db, user.id)
    prefs = db.execute(
        select(UserPreference).where(UserPreference.user_id == user.id)
    ).scalar_one_or_none()
    if prefs is None:
        prefs = UserPreference(user_id=user.id, preferred_cuisines=[], avoid_cross_contamination=True)
        db.add(prefs)

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.diet is not None:
        profile.diet = normalize_diet(payload.diet, strict=True)
    if payload.allergens is not None:
        profile.allergens = normalize_allergens(payload.allergens)
    if payload.city is not None:
        new_city = normalize_city(payload.city, strict=True)
        city_changed = new_city != profile.city
        profile.city = new_city
        if city_changed:
            # Keep default address coordinates synced to the user's new city.
            default_addr = get_default_address(db, user.id, new_city)
            if default_addr.city != new_city:
                lat, lng, area_line, pincode = CITY_DEFAULT_COORDS[new_city]
                default_addr.city = new_city
                default_addr.lat = lat
                default_addr.lng = lng
                default_addr.area = area_line
                default_addr.line1 = f"{area_line}, {new_city}"
                default_addr.pincode = pincode

    if payload.clear_budget:
        profile.budget = None
    elif payload.budget is not None:
        profile.budget = payload.budget

    if payload.preferences is not None:
        p = payload.preferences
        if p.default_spice_level is not None:
            prefs.default_spice_level = p.default_spice_level
        if p.preferred_cuisines is not None:
            prefs.preferred_cuisines = [c.strip() for c in p.preferred_cuisines if c.strip()]
        if p.max_eta_minutes is not None:
            prefs.max_eta_minutes = p.max_eta_minutes
        if p.avoid_cross_contamination is not None:
            prefs.avoid_cross_contamination = p.avoid_cross_contamination
        if p.notes is not None:
            prefs.notes = p.notes.strip()

    db.commit()
    db.refresh(user)
    return build_profile_out(db, user)


def add_address(db: Session, user: User, payload: AddressIn) -> AddressOut:
    city = normalize_city(payload.city, strict=True)
    default_lat, default_lng, _, _ = CITY_DEFAULT_COORDS[city]
    lat = payload.lat if payload.lat is not None else default_lat
    lng = payload.lng if payload.lng is not None else default_lng

    if payload.is_default:
        existing = list(
            db.execute(select(Address).where(Address.user_id == user.id)).scalars()
        )
        for a in existing:
            a.is_default = False

    addr = Address(
        id=_new_id("addr"),
        user_id=user.id,
        label=payload.label.strip(),
        line1=payload.line1.strip(),
        area=payload.area.strip(),
        city=city,
        pincode=payload.pincode.strip(),
        lat=lat,
        lng=lng,
        is_default=payload.is_default,
    )
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return AddressOut.model_validate(addr)


def delete_address(db: Session, user: User, address_id: str) -> None:
    addr = db.execute(
        select(Address).where(Address.id == address_id, Address.user_id == user.id)
    ).scalar_one_or_none()
    if not addr:
        raise GuardrailViolationError("ADDRESS_NOT_FOUND", "Address not found.", status_code=404)
    all_addrs = list(db.execute(select(Address).where(Address.user_id == user.id)).scalars())
    if len(all_addrs) <= 1:
        raise GuardrailViolationError(
            "CANNOT_DELETE_LAST_ADDRESS",
            "At least one delivery address is required.",
            status_code=400,
        )
    was_default = addr.is_default
    db.delete(addr)
    db.flush()
    if was_default:
        fallback = next(a for a in all_addrs if a.id != address_id)
        fallback.is_default = True
    db.commit()
