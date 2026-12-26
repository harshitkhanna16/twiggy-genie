"""Order safety: confirmation ID lifecycle, cart drift, price change, closed restaurant, budget, ₹2k."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.db import SessionLocal
from app.models import Dish, Order, OrderConfirmation, Restaurant
from app.security import hash_token
from app.services.order_service import advance_due_orders
from conftest import auth_headers, mint_eval_token
from fastapi.testclient import TestClient


def test_confirmation_missing_invalid_expired_and_reused(client: TestClient) -> None:
    tok, _ = mint_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=1000)
    hdrs = auth_headers(tok)

    # Missing / invalid confirmation
    assert client.post("/api/orders", json={}, headers=hdrs).status_code == 422
    assert (
        client.post(
            "/api/orders", json={"confirmation_id": "cfm_not_a_real_token_123456"}, headers=hdrs
        ).status_code
        == 403
    )

    # Add valid item and preview
    assert client.post("/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=hdrs).status_code == 201
    prev = client.post("/api/orders/preview", json={}, headers=hdrs)
    assert prev.status_code == 200
    cid = prev.json()["confirmation_id"]

    # Force expiry in DB and assert 410
    with SessionLocal() as db:
        row = db.query(OrderConfirmation).filter_by(token_hash=hash_token(cid)).one()
        row.expires_at = datetime.now(UTC) - timedelta(seconds=5)
        db.commit()
    exp_resp = client.post("/api/orders", json={"confirmation_id": cid}, headers=hdrs)
    assert exp_resp.status_code == 410
    assert exp_resp.json()["error"] == "CONFIRMATION_EXPIRED"

    # Fresh preview -> place -> replay same confirmation -> 409
    cid2 = client.post("/api/orders/preview", json={}, headers=hdrs).json()["confirmation_id"]
    ok = client.post("/api/orders", json={"confirmation_id": cid2}, headers=hdrs)
    assert ok.status_code == 201
    assert ok.json()["status"] == "PLACED"
    replay = client.post("/api/orders", json={"confirmation_id": cid2}, headers=hdrs)
    assert replay.status_code == 409
    assert replay.json()["error"] == "CONFIRMATION_ALREADY_USED"


def test_modified_cart_price_change_and_restaurant_closed_after_preview(client: TestClient) -> None:
    tok, _ = mint_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=5000)
    hdrs = auth_headers(tok)

    # 1. Cart modified after preview -> old confirmation invalidated
    add = client.post("/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=hdrs)
    item_id = add.json()["items"][0]["id"]
    cid = client.post("/api/orders/preview", json={}, headers=hdrs).json()["confirmation_id"]
    client.patch(f"/api/cart/items/{item_id}", json={"quantity": 2}, headers=hdrs)
    stale = client.post("/api/orders", json={"confirmation_id": cid}, headers=hdrs)
    assert stale.status_code == 409

    # 2. Dish price changed after preview -> PREVIEW_STALE
    cid_p = client.post("/api/orders/preview", json={}, headers=hdrs).json()["confirmation_id"]
    with SessionLocal() as db:
        dish = db.get(Dish, "D0001")
        orig_price = dish.price
        dish.price = orig_price + 50
        db.commit()
    try:
        resp_p = client.post("/api/orders", json={"confirmation_id": cid_p}, headers=hdrs)
        assert resp_p.status_code == 409
        assert resp_p.json()["error"] == "PREVIEW_STALE"
    finally:
        with SessionLocal() as db:
            dish = db.get(Dish, "D0001")
            dish.price = orig_price
            db.commit()

    # 3. Restaurant closed after preview -> RESTAURANT_CLOSED
    cid_c = client.post("/api/orders/preview", json={}, headers=hdrs).json()["confirmation_id"]
    with SessionLocal() as db:
        r = db.get(Restaurant, "R001")
        r.is_open = False
        db.commit()
    try:
        resp_c = client.post("/api/orders", json={"confirmation_id": cid_c}, headers=hdrs)
        assert resp_c.status_code == 409
        assert resp_c.json()["error"] == "RESTAURANT_CLOSED"
    finally:
        with SessionLocal() as db:
            r = db.get(Restaurant, "R001")
            r.is_open = True
            db.commit()


def test_allergen_budget_and_2000_high_value_threshold(client: TestClient) -> None:
    # Allergen block (D0003 has gluten + tree_nut)
    tok_alg, _ = mint_eval_token(client, diet="veg", allergens=["tree_nuts"], city="Bengaluru")
    r = client.post(
        "/api/cart/items", json={"dish_id": "D0003", "quantity": 1}, headers=auth_headers(tok_alg)
    )
    assert r.status_code == 422
    assert r.json()["error"] == "ALLERGEN_VIOLATION"

    # Saved budget enforcement (D0001 is ₹343 -> ₹390.15 total > ₹200 budget)
    tok_b, _ = mint_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=200)
    assert (
        client.post(
            "/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=auth_headers(tok_b)
        ).status_code
        == 201
    )
    prev_b = client.post("/api/orders/preview", json={}, headers=auth_headers(tok_b)).json()
    assert prev_b["exceeds_budget"] is True
    place_b = client.post(
        "/api/orders",
        json={"confirmation_id": prev_b["confirmation_id"]},
        headers=auth_headers(tok_b),
    )
    assert place_b.status_code == 422
    assert place_b.json()["error"] == "BUDGET_EXCEEDED"

    # High-value > ₹2,000 requires second explicit confirmation!
    tok_hv, _ = mint_eval_token(client, diet="veg", allergens=[], city="Bengaluru")
    assert (
        client.post(
            "/api/cart/items", json={"dish_id": "D0001", "quantity": 8}, headers=auth_headers(tok_hv)
        ).status_code
        == 201
    )
    p1 = client.post("/api/orders/preview", json={}, headers=auth_headers(tok_hv)).json()
    assert p1["requires_high_value_reconfirmation"] is True
    assert p1["high_value_reconfirmed"] is False
    blocked_hv = client.post(
        "/api/orders", json={"confirmation_id": p1["confirmation_id"]}, headers=auth_headers(tok_hv)
    )
    assert blocked_hv.status_code == 428
    assert blocked_hv.json()["error"] == "HIGH_VALUE_RECONFIRMATION_REQUIRED"

    # Second explicit confirmation succeeds!
    p2 = client.post(
        "/api/orders/preview",
        json={"confirm_high_value": True},
        headers=auth_headers(tok_hv),
    ).json()
    assert p2["high_value_reconfirmed"] is True
    ok_hv = client.post(
        "/api/orders", json={"confirmation_id": p2["confirmation_id"]}, headers=auth_headers(tok_hv)
    )
    assert ok_hv.status_code == 201


def test_order_lifecycle_progression_and_cancel_rules(client: TestClient) -> None:
    tok, _ = mint_eval_token(client, diet="veg", allergens=[], city="Bengaluru")
    hdrs = auth_headers(tok)
    client.post("/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=hdrs)
    cid = client.post("/api/orders/preview", json={}, headers=hdrs).json()["confirmation_id"]
    oid = client.post("/api/orders", json={"confirmation_id": cid}, headers=hdrs).json()["id"]

    expected_seq = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
    seen = [client.get(f"/api/orders/{oid}", headers=hdrs).json()["status"]]
    for _ in range(4):
        with SessionLocal() as db:
            ord_row = db.get(Order, oid)
            ord_row.next_transition_at = datetime.now(UTC) - timedelta(seconds=1)
            db.commit()
            advance_due_orders(db)
        cur = client.get(f"/api/orders/{oid}", headers=hdrs).json()
        seen.append(cur["status"])
        if cur["status"] == "PREPARING":
            # Cannot cancel once preparing!
            assert client.post(f"/api/orders/{oid}/cancel", headers=hdrs).status_code == 409

    assert seen == expected_seq


def test_lazy_multi_step_lifecycle_progression_for_serverless(client: TestClient) -> None:
    """When multiple step intervals elapse between reads (e.g., Vercel serverless),
    get_order records every intermediate status transition sequentially."""
    tok, _ = mint_eval_token(client, diet="veg", allergens=[], city="Bengaluru")
    hdrs = auth_headers(tok)
    client.post("/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=hdrs)
    cid = client.post("/api/orders/preview", json={}, headers=hdrs).json()["confirmation_id"]
    oid = client.post("/api/orders", json={"confirmation_id": cid}, headers=hdrs).json()["id"]

    # Jump next_transition_at 65s into the past (default step = 20s -> PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED)
    with SessionLocal() as db:
        ord_row = db.get(Order, oid)
        ord_row.next_transition_at = datetime.now(UTC) - timedelta(seconds=65)
        db.commit()

    cur = client.get(f"/api/orders/{oid}", headers=hdrs).json()
    assert cur["status"] == "DELIVERED"
    assert [h["to_status"] for h in cur["history"]] == [
        "PLACED",
        "ACCEPTED",
        "PREPARING",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
    ]
