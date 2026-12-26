#!/usr/bin/env python3
"""Real external MCP SDK Streamable HTTP client smoke test verifying all 8 Twiggy tools."""

from __future__ import annotations

import asyncio
import json
import sys

import httpx
from mcp.client.session import ClientSession
from mcp.client.streamable_http import streamable_http_client


async def verify(base_url: str = "http://127.0.0.1:8000") -> None:
    mcp_url = f"{base_url.rstrip('/')}/mcp"
    print(f"1. Checking /health at {base_url}...")
    async with httpx.AsyncClient(timeout=15.0) as client:
        h = await client.get(f"{base_url}/health")
        h.raise_for_status()
        print("   Health:", h.json())

        print("2. Requesting eval token via POST /api/eval/token...")
        ev = await client.post(
            f"{base_url}/api/eval/token",
            json={
                "diet": "veg",
                "allergens": ["peanuts"],
                "city": "Bangalore",
                "budget": 500,
            },
        )
        ev.raise_for_status()
        token = ev.json()["token"]
        print(f"   Issued token length={len(token)}")

        print("3. Confirming unauthenticated /mcp returns 401...")
        unauth = await client.post(
            mcp_url,
            json={"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}},
        )
        assert unauth.status_code == 401, f"Expected 401, got {unauth.status_code}"
        print("   Correctly rejected with HTTP 401!")

    print(f"4. Connecting official MCP Streamable HTTP client to {mcp_url}...")
    async with httpx.AsyncClient(
        headers={"Authorization": f"Bearer {token}"}, timeout=30.0
    ) as http_client:
        async with streamable_http_client(mcp_url, http_client=http_client) as streams:
            read_stream, write_stream = streams[0], streams[1]
            async with ClientSession(read_stream, write_stream) as session:
                init_res = await session.initialize()
                print(f"   Connected to server: {init_res.server_info.name} v{init_res.server_info.version}")

                tools_res = await session.list_tools()
                names = [t.name for t in tools_res.tools]
                print("   Exposed tools:", names)
                expected = {
                    "search_restaurants",
                    "get_menu",
                    "add_to_cart",
                    "view_cart",
                    "preview_order",
                    "place_order",
                    "track_order",
                    "cancel_order",
                }
                assert expected == set(names), f"Mismatch! Expected {expected}, got {set(names)}"

                sr = await session.call_tool(
                    "search_restaurants",
                    {"city": "Bengaluru", "diet": "veg", "allergens": ["peanuts"], "max_price": 260, "spice_level": 3},
                )
                assert not getattr(sr, "is_error", False), sr
                sr_data = json.loads(sr.content[0].text)
                print(f"   search_restaurants returned {sr_data['count']} open restaurants.")

                gm = await session.call_tool("get_menu", {"restaurant_id": "R001"})
                assert not getattr(gm, "is_error", False), gm
                gm_data = json.loads(gm.content[0].text)
                print(f"   get_menu(R001) returned {gm_data['total_dishes']} dishes.")

                ac = await session.call_tool("add_to_cart", {"dish_id": "D0001", "quantity": 1})
                assert not getattr(ac, "is_error", False), ac
                ac_data = json.loads(ac.content[0].text)
                print(f"   add_to_cart(D0001) cart_total=₹{ac_data['cart_total']:.2f}")

                vc = await session.call_tool("view_cart", {})
                assert not getattr(vc, "is_error", False), vc
                print("   view_cart OK.")

                po = await session.call_tool(
                    "preview_order", {"delivery_instructions": "Leave at door"}
                )
                assert not getattr(po, "is_error", False), po
                po_data = json.loads(po.content[0].text)
                cid = po_data["confirmation_id"]
                print(f"   preview_order OK, confirmation_id={cid[:12]}..., eta={po_data['eta_minutes']}m")

                # Place order
                pl = await session.call_tool("place_order", {"confirmation_id": cid})
                assert not getattr(pl, "is_error", False), pl
                pl_data = json.loads(pl.content[0].text)
                oid = pl_data["order_id"]
                print(f"   place_order OK, order_id={oid}, status={pl_data['status']}")

                # Replay same confirmation_id -> MUST fail!
                replay = await session.call_tool("place_order", {"confirmation_id": cid})
                assert getattr(replay, "is_error", False), "Single-use confirmation replay MUST fail!"
                print("   Single-use replay correctly rejected!")

                # Track order
                tr = await session.call_tool("track_order", {"order_id": oid})
                assert not getattr(tr, "is_error", False), tr
                print(f"   track_order OK, status={json.loads(tr.content[0].text)['current_status']}")

                # Cancel order
                cn = await session.call_tool("cancel_order", {"order_id": oid})
                assert not getattr(cn, "is_error", False), cn
                print(f"   cancel_order OK, status={json.loads(cn.content[0].text)['updated_status']}")

    print("\nALL 8 MCP TOOLS VERIFIED END-TO-END OVER STREAMABLE HTTP!")


if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
    asyncio.run(verify(url))
