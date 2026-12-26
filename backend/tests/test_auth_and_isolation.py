"""Authentication, evaluation token contract, expiry, and cross-user isolation tests."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import jwt
from app.config import get_settings
from conftest import auth_headers, mint_eval_token
from fastapi.testclient import TestClient


def test_eval_token_contract_and_aliases(client: TestClient) -> None:
    tok1, d1 = mint_eval_token(
        client, diet="veg", allergens=["peanuts"], city="Bangalore", budget=500
    )
    tok2, d2 = mint_eval_token(
        client, diet="jain", allergens=["dairy"], city="Bombay", budget=400
    )
    assert tok1 != tok2
    assert d1["user_id"] != d2["user_id"]
    assert d1["profile"]["city"] == "Bengaluru"
    assert d1["profile"]["allergens"] == ["peanut"]
    assert d1["profile"]["budget"] == 500
    assert d2["profile"]["city"] == "Mumbai"
    assert d2["profile"]["diet"] == "jain"


def test_eval_token_invalid_inputs_rejected(client: TestClient) -> None:
    assert (
        client.post(
            "/api/eval/token",
            json={"diet": "carnivore", "allergens": [], "city": "Bengaluru"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/eval/token",
            json={"diet": "veg", "allergens": [], "city": "Atlantis"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/eval/token",
            json={"diet": "veg", "allergens": [], "city": "Delhi", "budget": -10},
        ).status_code
        == 422
    )


def test_signup_login_and_expired_token(client: TestClient) -> None:
    signup = client.post(
        "/api/auth/signup",
        json={
            "email": "alice.test@example.com",
            "password": "StrongPassword!123",
            "full_name": "Alice Test",
            "diet": "eggetarian",
            "allergens": ["shellfish"],
            "city": "Pune",
            "budget": 600,
        },
    )
    assert signup.status_code == 201, signup.text
    uid = signup.json()["user_id"]

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/signup",
        json={
            "email": "alice.test@example.com",
            "password": "StrongPassword!123",
            "diet": "veg",
            "city": "Pune",
        },
    )
    assert dup.status_code == 409

    # Login works
    login = client.post(
        "/api/auth/login",
        json={"email": "alice.test@example.com", "password": "StrongPassword!123"},
    )
    assert login.status_code == 200
    assert login.json()["user_id"] == uid

    # Wrong password rejected
    bad = client.post(
        "/api/auth/login",
        json={"email": "alice.test@example.com", "password": "WrongPassword"},
    )
    assert bad.status_code == 401

    # Expired token rejected
    settings = get_settings()
    now = datetime.now(UTC)
    expired = jwt.encode(
        {
            "sub": uid,
            "jti": "expired-jti",
            "type": "access",
            "iss": settings.jwt_issuer,
            "aud": settings.jwt_audience,
            "iat": int((now - timedelta(hours=2)).timestamp()),
            "exp": int((now - timedelta(hours=1)).timestamp()),
        },
        settings.resolved_jwt_secret(),
        algorithm=settings.jwt_algorithm,
    )
    assert client.get("/api/profile", headers=auth_headers(expired)).status_code == 401


def test_cross_user_cart_order_and_confirmation_isolation(client: TestClient) -> None:
    tok_a, _ = mint_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=1000)
    tok_b, _ = mint_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=1000)

    add_a = client.post(
        "/api/cart/items",
        json={"dish_id": "D0001", "quantity": 1},
        headers=auth_headers(tok_a),
    )
    assert add_a.status_code == 201
    item_a_id = add_a.json()["items"][0]["id"]

    # User B sees empty cart and cannot modify/delete User A's cart item
    assert client.get("/api/cart", headers=auth_headers(tok_b)).json()["item_count"] == 0
    assert (
        client.patch(
            f"/api/cart/items/{item_a_id}",
            json={"quantity": 5},
            headers=auth_headers(tok_b),
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"/api/cart/items/{item_a_id}",
            headers=auth_headers(tok_b),
        ).status_code
        == 404
    )

    # User A generates confirmation ID; User B cannot hijack it!
    prev_a = client.post("/api/orders/preview", json={}, headers=auth_headers(tok_a))
    assert prev_a.status_code == 200
    cid_a = prev_a.json()["confirmation_id"]
    client.post(
        "/api/cart/items",
        json={"dish_id": "D0001", "quantity": 1},
        headers=auth_headers(tok_b),
    )
    hijack = client.post(
        "/api/orders", json={"confirmation_id": cid_a}, headers=auth_headers(tok_b)
    )
    assert hijack.status_code == 403

    # User A places order; User B cannot view or cancel User A's order
    ord_a = client.post(
        "/api/orders", json={"confirmation_id": cid_a}, headers=auth_headers(tok_a)
    )
    assert ord_a.status_code == 201
    oid_a = ord_a.json()["id"]
    assert client.get(f"/api/orders/{oid_a}", headers=auth_headers(tok_b)).status_code == 404
    assert (
        client.post(f"/api/orders/{oid_a}/cancel", headers=auth_headers(tok_b)).status_code
        == 404
    )
