"""User profile, preferences, and delivery address endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.schemas import AddressIn, AddressOut, ProfileOut, ProfileUpdate
from app.security import get_current_user
from app.services.auth_service import (
    add_address,
    build_profile_out,
    delete_address,
    update_profile,
)

router = APIRouter(prefix="/api", tags=["profile"])


@router.get("/profile", response_model=ProfileOut)
def get_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProfileOut:
    return build_profile_out(db, current_user)


@router.patch("/profile", response_model=ProfileOut)
def patch_profile(
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProfileOut:
    return update_profile(db, current_user, payload)


@router.get("/addresses", response_model=list[AddressOut])
def list_addresses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AddressOut]:
    return build_profile_out(db, current_user).addresses


@router.post("/addresses", response_model=AddressOut, status_code=201)
def create_address(
    payload: AddressIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AddressOut:
    return add_address(db, current_user, payload)


@router.delete("/addresses/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_address(
    address_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    delete_address(db, current_user, address_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
