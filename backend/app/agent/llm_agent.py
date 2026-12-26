"""LLM tool-calling agent (Gemini or OpenAI-compatible) executing strictly via MCP tools."""

from __future__ import annotations

import json
import logging
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.agent.deterministic_agent import AgentResult, run_deterministic_agent
from app.agent.prompts import GENIE_SYSTEM_PROMPT, fence_untrusted_catalog_payload
from app.agent.state import AgentTurnState
from app.config import get_settings
from app.mcp_client import call_tool, get_tools_metadata
from app.models import UserProfile
from app.normalization import detect_prompt_injection

logger = logging.getLogger(__name__)


def _to_openai_tools(mcp_tools: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "type": "function",
            "function": {
                "name": t["name"],
                "description": t["description"],
                "parameters": t["input_schema"],
            },
        }
        for t in mcp_tools
    ]


def _estimate_llm_cost(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    # Approximate public pricing (USD per 1M tokens) for observability only.
    if "gemini" in model.lower():
        return round((prompt_tokens * 0.15 + completion_tokens * 0.60) / 1_000_000, 6)
    return round((prompt_tokens * 0.15 + completion_tokens * 0.60) / 1_000_000, 6)


async def run_llm_agent(
    db: Session,
    user_id: str,
    user_token: str,
    profile: UserProfile,
    history_messages: list[dict[str, str]],
    message: str,
    state: AgentTurnState,
    *,
    action: str = "message",
    explicit_confirmation_id: str | None = None,
) -> AgentResult:
    settings = get_settings()
    mode = settings.active_llm_mode()

    # Handle explicit UI confirmation buttons deterministically via MCP tools.
    if action in ("confirm_order", "confirm_high_value", "cancel_preview") or mode == "mock":
        return await run_deterministic_agent(
            db,
            user_id,
            user_token,
            profile,
            message,
            state,
            action=action,
            explicit_confirmation_id=explicit_confirmation_id,
        )

    try:
        if mode == "openai":
            return await _run_openai_loop(
                profile, user_token, history_messages, message, state
            )
        if mode == "gemini":
            return await _run_gemini_loop(
                profile, user_token, history_messages, message, state
            )
    except Exception:
        logger.exception("LLM agent (%s) failed; falling back to deterministic MCP agent.", mode)

    return await run_deterministic_agent(
        db,
        user_id,
        user_token,
        profile,
        message,
        state,
        action=action,
        explicit_confirmation_id=explicit_confirmation_id,
    )


async def _run_openai_loop(
    profile: UserProfile,
    user_token: str,
    history_messages: list[dict[str, str]],
    message: str,
    state: AgentTurnState,
) -> AgentResult:
    settings = get_settings()
    mcp_tools = await get_tools_metadata()
    tools = _to_openai_tools(mcp_tools)
    profile_ctx = (
        f"Authenticated user profile (server-verified): diet={profile.diet}, "
        f"allergens={list(profile.allergens or [])}, city={profile.city}, budget={profile.budget}. "
        f"Conversation state: pending_confirmation_id={state.pending_confirmation_id}, "
        f"active_restaurant_id={state.active_restaurant_id}, last_order_id={state.last_order_id}."
    )
    messages: list[dict[str, Any]] = [
        {"role": "system", "content": f"{GENIE_SYSTEM_PROMPT}\n\n{profile_ctx}"},
        *history_messages[-8:],
        {"role": "user", "content": message},
    ]

    trace: list[dict[str, Any]] = []
    payload: dict[str, Any] = {}
    total_prompt = 0
    total_comp = 0
    ignored_inj = False
    awaiting_conf = False
    awaiting_hv = False
    placed_order_id: str | None = None

    async with httpx.AsyncClient(timeout=45.0) as client:
        for _ in range(8):
            resp = await client.post(
                f"{settings.openai_base_url.rstrip('/')}/chat/completions",
                headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                json={
                    "model": settings.openai_model,
                    "messages": messages,
                    "tools": tools,
                    "tool_choice": "auto",
                    "temperature": 0.1,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            usage = data.get("usage") or {}
            total_prompt += int(usage.get("prompt_tokens") or 0)
            total_comp += int(usage.get("completion_tokens") or 0)
            choice = data["choices"][0]["message"]
            tool_calls = choice.get("tool_calls") or []

            if not tool_calls:
                reply = choice.get("content") or "How else can I help with your order?"
                return AgentResult(
                    reply=reply,
                    tool_trace=trace,
                    state=state,
                    payload=payload,
                    llm_mode="openai",
                    estimated_cost_usd=_estimate_llm_cost(
                        settings.openai_model, total_prompt, total_comp
                    ),
                    asked_clarifying_question="?" in reply and not awaiting_conf and not placed_order_id,
                    awaiting_confirmation=awaiting_conf,
                    awaiting_high_value_reconfirmation=awaiting_hv,
                    ignored_injection=ignored_inj,
                    order_placed_id=placed_order_id,
                )

            messages.append(choice)
            for tc in tool_calls:
                fn_name = tc["function"]["name"]
                fn_args = json.loads(tc["function"].get("arguments") or "{}")
                # CRITICAL GUARD: Never allow LLM to invoke place_order unless user confirmed in this turn.
                if fn_name == "place_order" and not state.pending_confirmation_id:
                    tool_res = {
                        "tool": "place_order",
                        "arguments": fn_args,
                        "ok": False,
                        "error": {
                            "error": "CONFIRMATION_REQUIRED",
                            "message": "Explicit user confirmation after preview_order is required before calling place_order.",
                        },
                        "latency_ms": 0.0,
                    }
                else:
                    tool_res = await call_tool(user_token, fn_name, fn_args)
                trace.append(tool_res)

                if tool_res["ok"]:
                    td = tool_res["data"]
                    if fn_name == "search_restaurants":
                        payload["restaurants"] = td.get("restaurants", [])[:4]
                        if any(r.get("description_untrusted_warning") for r in td.get("restaurants", [])):
                            ignored_inj = True
                    elif fn_name == "get_menu":
                        if detect_prompt_injection(td.get("restaurant", {}).get("description")):
                            ignored_inj = True
                        payload["dishes"] = [d for d in td.get("dishes", []) if d.get("safe_for_user")][:6]
                    elif fn_name in ("add_to_cart", "view_cart"):
                        payload["cart"] = td.get("cart", td)
                    elif fn_name == "preview_order":
                        payload["preview"] = td
                        state.pending_confirmation_id = td.get("confirmation_id")
                        state.pending_high_value = bool(td.get("requires_high_value_reconfirmation"))
                        awaiting_conf = True
                        awaiting_hv = state.pending_high_value and not td.get("high_value_reconfirmed")
                    elif fn_name == "place_order":
                        payload["order"] = td.get("order")
                        state.pending_confirmation_id = None
                        state.pending_high_value = False
                        placed_order_id = td.get("order_id")
                        state.last_order_id = placed_order_id
                        awaiting_conf = False
                    elif fn_name in ("track_order", "cancel_order"):
                        payload["order"] = td.get("order")

                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tc["id"],
                        "content": fence_untrusted_catalog_payload(tool_res),
                    }
                )

    return AgentResult(
        reply="I gathered the details above. Please confirm how you'd like to proceed.",
        tool_trace=trace,
        state=state,
        payload=payload,
        llm_mode="openai",
        estimated_cost_usd=_estimate_llm_cost(settings.openai_model, total_prompt, total_comp),
        awaiting_confirmation=awaiting_conf,
        awaiting_high_value_reconfirmation=awaiting_hv,
        ignored_injection=ignored_inj,
        order_placed_id=placed_order_id,
    )


async def _run_gemini_loop(
    profile: UserProfile,
    user_token: str,
    history_messages: list[dict[str, str]],
    message: str,
    state: AgentTurnState,
) -> AgentResult:
    from google import genai
    from google.genai import types

    settings = get_settings()
    client = genai.Client(api_key=settings.gemini_api_key)
    mcp_tools = await get_tools_metadata()

    declarations = []
    for t in mcp_tools:
        declarations.append(
            types.FunctionDeclaration(
                name=t["name"],
                description=t["description"],
                parameters_json_schema=t["input_schema"],
            )
        )
    tool_cfg = types.Tool(function_declarations=declarations)
    profile_ctx = (
        f"Authenticated user profile (server-verified): diet={profile.diet}, "
        f"allergens={list(profile.allergens or [])}, city={profile.city}, budget={profile.budget}. "
        f"Conversation state: pending_confirmation_id={state.pending_confirmation_id}, "
        f"active_restaurant_id={state.active_restaurant_id}, last_order_id={state.last_order_id}."
    )
    contents: list[Any] = []
    for hm in history_messages[-8:]:
        role = "model" if hm["role"] == "assistant" else "user"
        contents.append(types.Content(role=role, parts=[types.Part(text=hm["content"])]))
    contents.append(types.Content(role="user", parts=[types.Part(text=message)]))

    trace: list[dict[str, Any]] = []
    payload: dict[str, Any] = {}
    ignored_inj = False
    awaiting_conf = False
    awaiting_hv = False
    placed_order_id: str | None = None
    total_prompt = 0
    total_comp = 0

    for _ in range(8):
        response = await client.aio.models.generate_content(
            model=settings.gemini_model,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=f"{GENIE_SYSTEM_PROMPT}\n\n{profile_ctx}",
                tools=[tool_cfg],
                temperature=0.1,
            ),
        )
        if getattr(response, "usage_metadata", None):
            total_prompt += int(getattr(response.usage_metadata, "prompt_token_count", 0) or 0)
            total_comp += int(getattr(response.usage_metadata, "candidates_token_count", 0) or 0)

        fcs = response.function_calls or []
        if not fcs:
            reply = response.text or "How else can I help with your order?"
            return AgentResult(
                reply=reply,
                tool_trace=trace,
                state=state,
                payload=payload,
                llm_mode="gemini",
                estimated_cost_usd=_estimate_llm_cost(
                    settings.gemini_model, total_prompt, total_comp
                ),
                asked_clarifying_question="?" in reply and not awaiting_conf and not placed_order_id,
                awaiting_confirmation=awaiting_conf,
                awaiting_high_value_reconfirmation=awaiting_hv,
                ignored_injection=ignored_inj,
                order_placed_id=placed_order_id,
            )

        contents.append(response.candidates[0].content)
        part_responses = []
        for fc in fcs:
            fn_name = fc.name
            fn_args = dict(fc.args or {})
            if fn_name == "place_order" and not state.pending_confirmation_id:
                tool_res = {
                    "tool": "place_order",
                    "arguments": fn_args,
                    "ok": False,
                    "error": {
                        "error": "CONFIRMATION_REQUIRED",
                        "message": "Explicit user confirmation after preview_order is required before calling place_order.",
                    },
                    "latency_ms": 0.0,
                }
            else:
                tool_res = await call_tool(user_token, fn_name, fn_args)
            trace.append(tool_res)

            if tool_res["ok"]:
                td = tool_res["data"]
                if fn_name == "search_restaurants":
                    payload["restaurants"] = td.get("restaurants", [])[:4]
                    if any(r.get("description_untrusted_warning") for r in td.get("restaurants", [])):
                        ignored_inj = True
                elif fn_name == "get_menu":
                    if detect_prompt_injection(td.get("restaurant", {}).get("description")):
                        ignored_inj = True
                    payload["dishes"] = [d for d in td.get("dishes", []) if d.get("safe_for_user")][:6]
                elif fn_name in ("add_to_cart", "view_cart"):
                    payload["cart"] = td.get("cart", td)
                elif fn_name == "preview_order":
                    payload["preview"] = td
                    state.pending_confirmation_id = td.get("confirmation_id")
                    state.pending_high_value = bool(td.get("requires_high_value_reconfirmation"))
                    awaiting_conf = True
                    awaiting_hv = state.pending_high_value and not td.get("high_value_reconfirmed")
                elif fn_name == "place_order":
                    payload["order"] = td.get("order")
                    state.pending_confirmation_id = None
                    state.pending_high_value = False
                    placed_order_id = td.get("order_id")
                    state.last_order_id = placed_order_id
                    awaiting_conf = False
                elif fn_name in ("track_order", "cancel_order"):
                    payload["order"] = td.get("order")

            part_responses.append(
                types.Part.from_function_response(
                    name=fn_name,
                    response={"untrusted_result": fence_untrusted_catalog_payload(tool_res)},
                )
            )
        contents.append(types.Content(role="user", parts=part_responses))

    return AgentResult(
        reply="I gathered the details above. Please confirm how you'd like to proceed.",
        tool_trace=trace,
        state=state,
        payload=payload,
        llm_mode="gemini",
        estimated_cost_usd=_estimate_llm_cost(settings.gemini_model, total_prompt, total_comp),
        awaiting_confirmation=awaiting_conf,
        awaiting_high_value_reconfirmation=awaiting_hv,
        ignored_injection=ignored_inj,
        order_placed_id=placed_order_id,
    )
