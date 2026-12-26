# Twiggy Genie — System Architecture

## Overview

Twiggy Genie implements a strict **single-source-of-truth commerce architecture** where both the interactive web assistant and external MCP clients (Claude Desktop, Cursor, MCP Inspector) execute identical backend business logic and safety guardrails.

```mermaid
flowchart LR
  subgraph Clients
    WEB["Next.js 15 Web App\n(Chat + Live Cart + Explore + Orders)"]
    EXT["External MCP Clients\n(Claude Desktop / Cursor / Inspector)"]
  end

  subgraph Backend["FastAPI Unified Backend (:8000)"]
    SSE["Genie AI Agent\n(Gemini / OpenAI / Deterministic Mock)\nPOST /api/chat (SSE)"]
    REST["Commerce REST API\n/api/*"]
    MCP["Remote Streamable HTTP MCP Server\nPOST/GET /mcp (Bearer JWT)\n8 Typed Tools"]
    SVC["Commerce & Safety Services\n(auth, catalog, guardrails, cart, orders)"]
    WORKER["Asyncio Lifecycle Simulator\nPLACED→ACCEPTED→PREPARING→OUT→DELIVERED"]
  end

  DB[("PostgreSQL (prod/Docker)\nSQLite WAL (local dev)\n120 restaurants · 3,000 dishes")]

  WEB -->|"REST + SSE + Bearer JWT"| REST
  WEB -->|"SSE Stream"| SSE
  SSE -->|"MCP SDK Dispatcher\n(same Bearer JWT)"| MCP
  EXT -->|"Streamable HTTP\nAuthorization: Bearer"| MCP
  MCP --> SVC
  REST --> SVC
  SVC --> DB
  WORKER --> DB
```

## Component Responsibilities

### 1. Commerce Services (`backend/app/services/`)
- `auth_service.py`: Signup, login, PBKDF2-HMAC-SHA256 hashing, JWT provisioning, `POST /api/eval/token` isolated user factory, profiles, preferences, and delivery addresses.
- `catalog_service.py`: Multi-criteria search across 120 restaurants & 3,000 dishes with SQL + Python defense-in-depth filtering. Uses the normalized `dish_allergens` join table and computes Haversine road ETA:
  ```
  straight_km = Haversine(restaurant.lat/lng, user.lat/lng)
  road_km     = straight_km * 1.25
  travel_min  = 3.0 + road_km * 2.1 * 1.15
  eta_minutes = ceil(dish.prep_minutes + travel_min)
  ```
- `guardrails.py`: Non-negotiable server-side safety enforcement for allergens (including conservative blocking of unknown allergens and implicit `egg` from `veg_type='egg'`), diet (`veg`, `jain`, `eggetarian`, `nonveg`), open-restaurant status, pricing math (`subtotal + 5% GST + ₹25 delivery + ₹5 platform fee`), saved budget caps, and the `> ₹2,000` high-value reconfirmation gate.
- `cart_service.py`: Transactional single-user cart with single-restaurant integrity, live version counter, deterministic SHA-256 `cart_fingerprint`, and immediate invalidation of unused `OrderConfirmation` rows on every mutation.
- `order_service.py`: Two-phase checkout (`preview_order` -> `place_order`), immutable item/price/address snapshots, CSPRNG SHA-256-hashed confirmation tokens, atomic single-use consumption, strict lifecycle state machine, and cancellation gates (`PLACED`/`ACCEPTED` only).
- `lifecycle_worker.py`: Background asyncio task advancing eligible orders deterministically every `LIFECYCLE_STEP_SECONDS` (default 20s) and recording every transition in `order_status_history`.

### 2. Remote MCP Server (`backend/app/mcp_server.py`)
Built with the official **MCP Python SDK (v2.4+)** `MCPServer` using stateless **Streamable HTTP** (`json_response=True`) mounted at `/mcp` (and `/mcp/` without 307 redirects).

- Protected by `BearerAuthMCPMiddleware` validating JWT issuer, audience, expiry, signature, and active user status.
- Binds `user_id` to a request-scoped `ContextVar`. **None of the 8 tools accept a `user_id` parameter.**
- Exposed tools:
  1. `search_restaurants`
  2. `get_menu`
  3. `add_to_cart`
  4. `view_cart`
  5. `preview_order`
  6. `place_order`
  7. `track_order`
  8. `cancel_order`

### 3. Genie AI Agent (`backend/app/agent/`)
- Supports **Gemini** (`GEMINI_API_KEY`), **OpenAI-compatible** (`OPENAI_API_KEY`), and **deterministic MCP mock mode** (`mock`) automatically via `LLM_PROVIDER=auto`.
- Every tool response returned to an LLM is wrapped in `<untrusted_catalog_data>...</untrusted_catalog_data>` delimiters with control-character stripping.
- Persists multi-turn conversations, structured slot state (`AgentTurnState`), and expandable tool traces in `conversations` and `conversation_messages`.
- Streams Server-Sent Events (`meta`, `tool_call`, `token`, `cart_update`, `payload`, `confirmation_required`, `order_placed`, `done`).

### 4. Database Schema (15 Tables)
`users`, `user_profiles`, `user_preferences`, `addresses`, `restaurants`, `dishes`, `dish_allergens`, `carts`, `cart_items`, `order_confirmations`, `orders`, `order_items`, `order_status_history`, `conversations`, `conversation_messages`.

Managed via **Alembic** (`backend/alembic/versions/0001_initial_schema.py`). Compatible with PostgreSQL 16 (Vercel/Neon/Docker/Render) and SQLite WAL (zero-setup local development & CI tests).

```mermaid
erDiagram
  users ||--|| user_profiles : has
  users ||--|| user_preferences : has
  users ||--o{ addresses : owns
  users ||--|| carts : owns
  users ||--o{ orders : places
  users ||--o{ order_confirmations : receives
  users ||--o{ conversations : owns
  restaurants ||--o{ dishes : serves
  dishes ||--o{ dish_allergens : tagged_with
  carts ||--o{ cart_items : contains
  dishes ||--o{ cart_items : references
  orders ||--o{ order_items : snapshots
  orders ||--o{ order_status_history : logs
  conversations ||--o{ conversation_messages : contains
```

## Architectural Trade-Offs

| Decision | Chosen Approach | Trade-Off & Rationale |
| --- | --- | --- |
| **Single-domain deployment** | **Vercel Services** (Next.js + FastAPI in one project) + Neon Postgres | Zero CORS friction, one URL for web app + `/api/*` + `/mcp`, and Neon free tier does not expire after 30 days. Trade-off: Vercel Services is in Beta and serverless functions are stateless. |
| **Order lifecycle on serverless** | Background `asyncio` loop locally/Docker **+** lazy sequential catch-up in `get_order` / `list_orders` / `track_order` | Guarantees deterministic `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` history even across serverless idle gaps with zero extra cron/worker cost. Trade-off: status advances on read/stream when running serverless rather than pushing proactively while idle. |
| **MCP transport** | Official MCP Python SDK v2.4+ **stateless Streamable HTTP** (`json_response=True`) | Scales horizontally on serverless and works cleanly with Claude Desktop, Cursor, and MCP Inspector without sticky session memory. Trade-off: no server-initiated push notifications over MCP. |
| **Cart restaurant policy** | Single-restaurant cart (`replace_cart=true` to switch) | Matches real food-delivery UX (Swiggy/Zomato) and keeps ETA/distance computation unambiguous. Trade-off: callers mixing restaurants must explicitly clear or pass `replace_cart=true`. |
| **Confirmation integrity** | CSPRNG `confirmation_id` stored as SHA-256 hash + canonical `cart_fingerprint` | Eliminates prompt-injection auto-ordering, replay attacks, cross-user hijacking, and TOCTOU price/status drift. Trade-off: adds one extra `preview_order` round trip before `place_order`. |
| **Agent reliability without API keys** | Deterministic MCP-backed fallback agent alongside Gemini & OpenAI tool-calling | Keeps all 8 MCP tools, safety rules, and M6 evaluations reproducible at `$0` cost when no LLM key is set. Trade-off: handles structured/semi-structured phrasing reliably via rules rather than open-ended creative prose. |
| **Database portability** | SQLAlchemy 2.x standard types + `dish_allergens` join table + `NullPool` on Vercel | Runs identically on SQLite WAL locally/CI and PostgreSQL in production without exhausting serverless connection limits. Trade-off: avoids Postgres-only extensions like `GIN` array indexes in favor of a portable relational join table. |
| **Availability flag** | Authoritative `is_open` boolean (`open_hours` stored and shown) | Ensures automated evaluations behave deterministically at any hour of day/night. Trade-off: does not dynamically close restaurants based on local wall-clock time vs `open_hours`. |
