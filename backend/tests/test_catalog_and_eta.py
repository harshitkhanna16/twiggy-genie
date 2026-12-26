"""Catalog seeding verification, search filters, ETA math, and closed-restaurant rejection."""

from __future__ import annotations

from conftest import auth_headers, mint_eval_token
from fastapi.testclient import TestClient


def test_seeded_counts_and_exact_ids(client: TestClient) -> None:
    health = client.get("/health").json()
    assert health["restaurants_seeded"] == 120
    assert health["dishes_seeded"] == 3000

    all_rests = client.get("/api/restaurants").json()
    assert len(all_rests) == 120

    r1 = client.get("/api/restaurants/R001/menu").json()
    assert r1["restaurant"]["id"] == "R001"
    assert r1["total_dishes"] == 25
    assert any(d["id"] == "D0001" for d in r1["dishes"])


def test_search_diet_allergen_price_spice_eta_filters(client: TestClient) -> None:
    tok, _ = mint_eval_token(client, diet="veg", allergens=["peanut"], city="Bengaluru")
    resp = client.get(
        "/api/search",
        params={"city": "Bengaluru", "max_price": 250, "spice_level": 3, "max_eta_minutes": 45},
        headers=auth_headers(tok),
    )
    assert resp.status_code == 200
    results = resp.json()
    assert len(results) > 0
    for rest in results:
        assert rest["city"] == "Bengaluru"
        assert rest["is_open"] is True
        for dish in rest["matching_dishes"]:
            assert dish["veg_type"] == "veg"
            assert "peanut" not in dish["allergens"]
            assert dish["price"] <= 250
            assert dish["spice_level"] >= 3
            assert dish["eta_minutes"] <= 45


def test_jain_never_assumes_veg_is_jain_friendly(client: TestClient) -> None:
    tok, _ = mint_eval_token(client, diet="jain", allergens=["gluten"], city="Delhi")
    results = client.get("/api/search", params={"city": "Delhi"}, headers=auth_headers(tok)).json()
    assert len(results) > 0
    for rest in results:
        for d in rest["matching_dishes"]:
            assert d["veg_type"] == "veg"
            assert d["jain_friendly"] is True
            assert "gluten" not in d["allergens"]

    # D0001 is veg but jain_friendly=False -> MUST be blocked for Jain user!
    block = client.post(
        "/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=auth_headers(tok)
    )
    assert block.status_code == 422
    assert block.json()["error"] == "DIET_VIOLATION"


def test_closed_restaurant_never_returned_or_ordered(client: TestClient) -> None:
    tok, _ = mint_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru")
    # R013 is closed in dataset
    r13 = client.get("/api/restaurants/R013").json()
    assert r13["is_open"] is False

    search = client.get("/api/search", params={"city": "Bengaluru"}, headers=auth_headers(tok)).json()
    assert all(r["id"] != "R013" for r in search)

    menu = client.get("/api/restaurants/R013/menu").json()
    closed_dish_id = menu["dishes"][0]["id"]
    resp = client.post(
        "/api/cart/items",
        json={"dish_id": closed_dish_id, "quantity": 1},
        headers=auth_headers(tok),
    )
    assert resp.status_code == 409
    assert resp.json()["error"] == "RESTAURANT_CLOSED"
