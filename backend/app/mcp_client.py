"""Unified MCP client bridge for the Genie Agent (in-process SDK or live HTTP /mcp)."""

from __future__ import annotations

import json
import time
from typing import Any

import httpx
from mcp.client.session import ClientSession
from mcp.client.streamable_http import streamable_http_client

from app.config import get_settings
from app.mcp_server import dispatch_mcp_tool, list_mcp_tool_schemas


async def call_tool(
    user_token: str,
    tool_name: str,
    arguments: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Call a Twiggy MCP tool using the authenticated user's Bearer token."""
    settings = get_settings()
    if settings.mcp_transport_mode == "http":
        return await _call_tool_over_http(
            settings.mcp_public_url, user_token, tool_name, arguments or {}
        )
    return await dispatch_mcp_tool(user_token, tool_name, arguments or {})


async def get_tools_metadata() -> list[dict[str, Any]]:
    return await list_mcp_tool_schemas()


async def _call_tool_over_http(
    mcp_url: str,
    user_token: str,
    tool_name: str,
    arguments: dict[str, Any],
) -> dict[str, Any]:
    started = time.perf_counter()
    headers = {"Authorization": f"Bearer {user_token}"}
    async with httpx.AsyncClient(headers=headers, timeout=30.0) as http_client:
        async with streamable_http_client(mcp_url, http_client=http_client) as streams:
            read_stream, write_stream = streams[0], streams[1]
            async with ClientSession(read_stream, write_stream) as session:
                await session.initialize()
                result = await session.call_tool(tool_name, arguments)
                latency_ms = round((time.perf_counter() - started) * 1000, 2)
                is_error = bool(
                    getattr(result, "is_error", False) or getattr(result, "isError", False)
                )
                content = getattr(result, "content", None) or []
                raw_text = getattr(content[0], "text", "") if content else ""
                structured = getattr(result, "structured_content", None) or getattr(
                    result, "structuredContent", None
                )
                if structured is not None:
                    parsed = structured
                elif raw_text:
                    try:
                        parsed = json.loads(raw_text)
                    except json.JSONDecodeError:
                        parsed = {"text": raw_text}
                else:
                    parsed = {}
                if is_error:
                    if isinstance(parsed, dict) and "error" in parsed:
                        err_obj = parsed
                    else:
                        j_idx = raw_text.find("{")
                        try:
                            err_obj = json.loads(raw_text[j_idx:]) if j_idx != -1 else {"message": raw_text}
                        except json.JSONDecodeError:
                            err_obj = {"error": "TOOL_ERROR", "message": raw_text}
                    return {
                        "tool": tool_name,
                        "arguments": arguments,
                        "ok": False,
                        "error": err_obj,
                        "latency_ms": latency_ms,
                    }
                return {
                    "tool": tool_name,
                    "arguments": arguments,
                    "ok": True,
                    "data": parsed,
                    "latency_ms": latency_ms,
                }
