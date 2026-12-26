"""MCP Server tool schema, auth, exact 8 tools, and user-isolation tests."""

from __future__ import annotations

import pytest
from app.mcp_server import dispatch_mcp_tool, list_mcp_tool_schemas
from conftest import mint_eval_token
from fastapi.testclient import TestClient


@pytest.mark.asyncio
async def test_mcp_exposes_exact_eight_tools_without_user_id() -> None:
    tools = await list_mcp_tool_schemas()
    names = {t["name"] for t in tools}
    assert names == {
        "search_restaurants",
        "get_menu",
        "add_to_cart",
        "view_cart",
        "preview_order",
        "place_order",
        "track_order",
        "cancel_order",
    }
    for t in tools:
        props = (t["input_schema"] or {}).get("properties", {})
        assert "user_id" not in props, f"Tool {t['name']} MUST NOT expose user_id!"


def test_mcp_http_rejects_unauthenticated_and_invalid_tokens(client: TestClient) -> None:
    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}}
    assert client.post("/mcp", json=body).status_code == 401
    assert (
        client.post("/mcp", json=body, headers={"Authorization": "Bearer garbage"}).status_code
        == 401
    )


@pytest.mark.asyncio
async def test_all_eight_mcp_tools_end_to_end_and_guardrails(client: TestClient) -> None:
    tok, _ = mint_eval_token(
        client, diet="veg", allergens=["peanuts"], city="Bangalore", budget=500
    )

    # 1. search_restaurants
    sr = await dispatch_mcp_tool(
        tok,
        "search_restaurants",
        {"city": "Bengaluru", "diet": "veg", "allergens": ["peanuts"], "max_price": 260, "spice_level": 3},
    )
    assert sr["ok"] is True
    assert sr["data"]["count"] > 0

    # 2. get_menu
    gm = await dispatch_mcp_tool(tok, "get_menu", {"restaurant_id": "R001"})
    assert gm["ok"] is True
    assert gm["data"]["total_dishes"] == 25

    # Reject nonveg dish D0002 (Chettinad Chicken) for veg user!
    bad_veg = await dispatch_mcp_tool(tok, "add_to_cart", {"dish_id": "D0002", "quantity": 1})
    assert bad_veg["ok"] is False
    assert bad_veg["error"]["error"] == "DIET_VIOLATION"

    # 3. add_to_cart (D0001 = Mysore Masala Dosa, veg, peanut-free, ₹343 -> ₹390.15 <= ₹500)
    ac = await dispatch_mcp_tool(tok, "add_to_cart", {"dish_id": "D0001", "quantity": 1})
    assert ac["ok"] is True
    assert ac["data"]["cart_total"] < 500

    # 4. view_cart
    vc = await dispatch_mcp_tool(tok, "view_cart", {})
    assert vc["ok"] is True
    assert vc["data"]["item_count"] == 1

    # 5. preview_order
    po = await dispatch_mcp_tool(tok, "preview_order", {"delivery_instructions": "No cutlery"})
    assert po["ok"] is True
    cid = po["data"]["confirmation_id"]
    assert cid.startswith("cfm_")

    # 6. place_order
    pl = await dispatch_mcp_tool(tok, "place_order", {"confirmation_id": cid})
    assert pl["ok"] is True
    oid = pl["data"]["order_id"]
    assert pl["data"]["status"] == "PLACED"

    # Replay must fail!
    rep = await dispatch_mcp_tool(tok, "place_order", {"confirmation_id": cid})
    assert rep["ok"] is False

    # 7. track_order
    tr = await dispatch_mcp_tool(tok, "track_order", {"order_id": oid})
    assert tr["ok"] is True
    assert tr["data"]["current_status"] == "PLACED"

    # 8. cancel_order
    cn = await dispatch_mcp_tool(tok, "cancel_order", {"order_id": oid})
    assert cn["ok"] is True
    assert cn["data"]["updated_status"] == "CANCELLED"
