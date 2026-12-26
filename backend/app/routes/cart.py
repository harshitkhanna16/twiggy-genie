"""Authenticated cart endpoints scoped strictly to the bearer-token user."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.schemas import AddToCartRequest, CartOut, UpdateCartItemRequest
from app.security import get_current_user
from app.services.cart_service import (
    add_item_to_cart,
    build_cart_out,
    clear_cart,
    remove_cart_item,
    update_cart_item,
)

router = APIRouter(prefix="/api/cart", tags=["cart"])


@router.get("", response_model=CartOut)
def get_cart(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartOut:
    return build_cart_out(db, current_user.id)


@router.post("/items", response_model=CartOut, status_code=201)
def post_cart_item(
    payload: AddToCartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartOut:
    return add_item_to_cart(
        db,
        current_user.id,
        dish_id=payload.dish_id,
        quantity=payload.quantity,
        replace_cart=payload.replace_cart,
    )


@router.patch("/items/{item_id}", response_model=CartOut)
def patch_cart_item(
    item_id: str,
    payload: UpdateCartItemRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartOut:
    return update_cart_item(
        db,
        current_user.id,
        item_id=item_id,
        quantity=payload.quantity,
    )


@router.delete("/items/{item_id}", response_model=CartOut)
def delete_cart_item(
    item_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartOut:
    return remove_cart_item(db, current_user.id, item_id=item_id)


@router.delete("", response_model=CartOut)
def delete_cart(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartOut:
    return clear_cart(db, current_user.id)
