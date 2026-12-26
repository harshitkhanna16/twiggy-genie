# Twiggy Genie

### Order food from any AI assistant, over MCP.

Twiggy Genie is a full-stack, end-to-end AI food ordering platform spanning **6 Indian cities** (Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune) with **120 real dataset restaurants** and **3,000 dishes**. It exposes identical commerce logic and non-negotiable safety guardrails to both the **Next.js web application** and external **MCP clients** (Claude Desktop, Cursor, MCP Inspector) over **Streamable HTTP (`/mcp`)**.

---

## 1. Architecture Diagram

```mermaid
flowchart LR
  subgraph Clients
    WEB["Twiggy Genie Web App\nNext.js 15 + Tailwind + Framer Motion"]
    EXT["External MCP Clients\nClaude Desktop / Cursor / MCP Inspector"]
  end

  subgraph Backend["FastAPI Unified Backend (:8000)"]
    AGENT["Genie AI Agent\nGemini / OpenAI / Deterministic Mock\nPOST /api/chat (SSE)"]
    REST["Commerce REST API\n/api/*"]
    MCP["Remote MCP Server\nStreamable HTTP /mcp\nBearer JWT · 8 Typed Tools"]
    SVC["Commerce & Guardrail Services\nauth · catalog · guardrails · cart · orders"]
    SIM["Order Lifecycle Worker\nPLACED→ACCEPTED→PREPARING→OUT→DELIVERED"]
  end

  DB[("PostgreSQL 16 (Docker/Prod)\nSQLite WAL (Local Dev)\n120 restaurants · 3,000 dishes")]

  WEB -->|"REST + SSE + Bearer JWT"| REST
  WEB -->|"SSE"| AGENT
  AGENT -->|"Official MCP SDK Dispatcher\n(no duplicate logic)"| MCP
  EXT -->|"Streamable HTTP\nAuthorization: Bearer"| MCP
  MCP --> SVC
  REST --> SVC
  SVC --> DB
  SIM --> DB
```

---

## 2. Technology Stack

- **Frontend:** Next.js 15, React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide Icons
- **Backend:** Python 3.11, FastAPI, SQLAlchemy 2.x, Alembic, Pydantic v2, PyJWT, Uvicorn
- **Database:** PostgreSQL 16 (`psycopg[binary]`) for production/Docker; SQLite (WAL + FK constraints) for zero-setup local dev & CI
- **MCP Server:** Official **MCP Python SDK (v2.4+)** `MCPServer`, stateless Streamable HTTP at `/mcp`, Bearer JWT authentication
- **AI Agent:** Gemini (`google-genai`), OpenAI-compatible tool calling, or deterministic MCP-backed mock mode when no API key is configured
- **Testing & CI:** Pytest, Pytest-Asyncio, Ruff, GitHub Actions, Docker & Docker Compose

---

## 3. Implemented Features

- Full **Twiggy Genie dataset** imported verbatim (120 restaurants `R001`–`R120`, 3,000 dishes `D0001`–`D3000`, 9 closed restaurants, 8 prompt-injection descriptions preserved as untrusted data).
- Standard **signup/login** + mandatory automated evaluation endpoint **`POST /api/eval/token`**.
- Multi-criteria safety-first search (city, cuisine, `veg` / `jain` / `eggetarian` / `nonveg`, allergens via normalized `dish_allergens` join table, price, spice `0–5`, rating, Haversine delivery ETA, open-only enforcement).
- **Exact 8 MCP tools** over Streamable HTTP (`/mcp`) with Bearer JWT auth and zero `user_id` parameters.
- **Two-phase cryptographic order confirmation**: `preview_order` mints a 256-bit CSPRNG, SHA-256-hashed, expiring (5 min), single-use `confirmation_id` bound to user + cart fingerprint; `place_order` atomically revalidates everything.
- **Non-negotiable backend guardrails**: allergen safety (unknown allergens blocked conservatively), strict Jain verification, budget cap enforcement (incl. 5% GST + ₹25 delivery + ₹5 platform fee), **₹2,000 double-confirmation gate**, prompt-injection fencing (`<untrusted_catalog_data>`), and strict cross-user isolation.
- **Order lifecycle simulator** (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) with live SSE updates and state-restricted cancellation (`PLACED`/`ACCEPTED`).
- **Multi-turn Genie Agent** with persisted conversation memory, ambiguity clarification, quantity edits (`"make it two"`), dish swaps, and expandable MCP tool trace.
- **Premium responsive UI**: Left sidebar (nav, chat history, active guardrails), central streaming chat (welcome screen, tool trace, dish cards, inline confirmation card, order tracking), live right cart panel, Explore 120-restaurant browser with menu drawer, Live Orders tracker, and Profile/Rules manager.

---

## 4. Folder Structure

```text
twiggy-genie/
├── backend/
│   ├── alembic/                 # Database migrations (0001_initial_schema.py)
│   ├── app/
│   │   ├── agent/               # Genie state, prompts, Gemini/OpenAI/deterministic agents, SSE runner
│   │   ├── routes/              # auth, profile, catalog, cart, orders, chat, health
│   │   ├── services/            # auth, catalog, guardrails, cart, orders, lifecycle worker
│   │   ├── config.py            # Env-driven Pydantic settings (zero hardcoded secrets)
│   │   ├── db.py                # SQLAlchemy engine & session factory
│   │   ├── main.py              # FastAPI + CORS + /mcp Streamable HTTP + lifespan
│   │   ├── mcp_client.py        # Unified MCP bridge for the Genie Web Agent
│   │   ├── mcp_server.py        # Official MCP SDK server + Bearer middleware + 8 tools
│   │   ├── models.py            # 15 relational tables
│   │   ├── normalization.py     # City/diet/allergen aliases & injection detection
│   │   ├── schemas.py           # Strict Pydantic v2 API contracts
│   │   └── security.py          # PBKDF2 hashing, JWT auth, CSPRNG confirmation tokens
│   ├── tests/                   # 17 comprehensive automated tests
│   ├── Dockerfile
│   ├── pyproject.toml
│   └── requirements.txt
├── frontend/
│   ├── src/app/                 # layout.tsx, globals.css, page.tsx
│   ├── src/components/          # Sidebar, ChatPanel, ToolTrace, CartPanel, DishCard, ExploreView, OrdersView, ProfileView
│   ├── src/lib/                 # api.ts, types.ts, utils.ts
│   ├── Dockerfile
│   └── package.json
├── data/raw/                    # Unmodified Twiggy dataset (JSON + CSV + intents.json)
├── scripts/
│   ├── seed_db.py               # Reproducible idempotent dataset seeder
│   ├── run_evals.py             # M6 40-intent + security evaluation suite
│   └── verify_mcp_client.py     # Live external MCP Streamable HTTP smoke test
├── reports/                     # Actual generated eval_report.json & eval_report.md
├── .github/workflows/ci.yml     # GitHub Actions CI (ruff, pytest, evals, frontend build)
├── docker-compose.yml           # PostgreSQL 16 + Backend/MCP + Frontend
├── render.yaml                  # Render blueprint for backend + Postgres
├── .env.example
├── ARCHITECTURE.md
├── SECURITY.md
├── API.md
└── EVALUATION.md
```

---

## 5. Installation & Environment Configuration

Copy `.env.example` to `.env` (never commit `.env`):

```bash
cp .env.example .env
```

Key environment variables:
- `DATABASE_URL` — PostgreSQL URL in prod/Docker (defaults to local `sqlite:///data/twiggy.db`)
- `JWT_SECRET_KEY` — required in production (`python3 -c "import secrets; print(secrets.token_urlsafe(48))"`)
- `CORS_ORIGINS` — comma-separated allowed origins (e.g. `https://your-app.vercel.app`)
- `LLM_PROVIDER` — `auto` (default), `gemini`, `openai`, or `mock`
- `GEMINI_API_KEY` / `OPENAI_API_KEY` — optional; without them the deterministic MCP mock agent runs automatically
- `NEXT_PUBLIC_API_URL` — backend base URL for the Next.js frontend (default `http://127.0.0.1:8000`)

---

## 6. Dataset Import & Database Migrations

```bash
# Create Python venv & install dependencies
uv venv --python 3.11 backend/.venv
uv pip install --python backend/.venv/bin/python -r backend/requirements.txt

# Run Alembic migrations
cd backend && .venv/bin/alembic upgrade head && cd ..

# Seed all 120 restaurants & 3,000 dishes (idempotent)
backend/.venv/bin/python scripts/seed_db.py
```

---

## 7. Running Locally

### Backend + Remote MCP Server (`/mcp`)
```bash
cd backend
.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
- REST API: `http://127.0.0.1:8000/docs`
- Health: `http://127.0.0.1:8000/health`
- Remote MCP endpoint: **`http://127.0.0.1:8000/mcp`**

### Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`. The app auto-provisions an isolated session via `POST /api/eval/token` (customizable anytime in **Profile & Rules**).

### Full Stack with Docker Compose (PostgreSQL 16)
```bash
docker compose up --build
```

### All-in-One-Go Deployment on Vercel (Vercel Services Beta + Neon Postgres)
This repository includes a root [`vercel.json`](vercel.json) configured with **Vercel Services** (currently in Beta on all plans) so **both** the Next.js frontend and the FastAPI + `/mcp` backend deploy together in **one single Vercel project**:
- `/` → `frontend/` (Next.js 15, calls same-origin `/api/*` automatically)
- `/api/*`, `/mcp`, `/health`, `/docs`, `/openapi.json` → `backend/` (FastAPI + Streamable HTTP MCP)

Steps:
1. Import `harshitkhanna16/twiggy-genie` at [vercel.com/new](https://vercel.com/new) (leave **Root Directory** as repo root `.`).
2. Add a Postgres integration from the **Storage** tab (e.g., **Neon** — injects `DATABASE_URL` / `POSTGRES_URL` automatically).
3. Add environment variable `JWT_SECRET_KEY` (random 32+ chars; generate with `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`). Optional: add `GEMINI_API_KEY` or `OPENAI_API_KEY`.
4. Click **Deploy** — the backend auto-creates tables, auto-seeds all **120 restaurants & 3,000 dishes** from the bundled `backend/data/raw/` on cold start, and advances order statuses lazily on `GET /api/orders/{id}` and MCP `track_order` so serverless execution requires zero always-on worker!

*(Alternative: deploy `backend/` + Postgres via [`render.yaml`](render.yaml) and `frontend/` on Vercel with `NEXT_PUBLIC_API_URL`.)*

---

## 8. Obtaining an Evaluation Token (`POST /api/eval/token`)

Every valid request creates a **fresh isolated user** with the provided profile and returns a cryptographically signed Bearer token valid on both the Commerce REST API and `/mcp`:

```bash
curl -s -X POST http://127.0.0.1:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanuts"],
    "city": "Bangalore",
    "budget": 500
  }'
```

Supported diets: `veg`, `jain`, `eggetarian`, `nonveg`.
Supported cities: `Bengaluru` (`Bangalore`), `Mumbai` (`Bombay`), `Delhi` (`New Delhi`), `Hyderabad`, `Chennai`, `Pune`.

Response:
```json
{
  "token": "<generated-bearer-token>",
  "user_id": "usr_...",
  "expires_at": "2026-12-25T18:00:00Z",
  "profile": { ... }
}
```

---

## 9. Connecting External MCP Clients

Replace `<YOUR_TOKEN>` with a token from `POST /api/eval/token` (and replace the URL with your deployed HTTPS URL in production).

### Claude Desktop (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "http://127.0.0.1:8000/mcp",
        "--header",
        "Authorization: Bearer <YOUR_TOKEN>"
      ]
    }
  }
}
```

### Cursor (`.cursor/mcp.json`)
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://127.0.0.1:8000/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_TOKEN>"
      }
    }
  }
}
```

### MCP Inspector
```bash
npx @modelcontextprotocol/inspector
```
1. Select **Transport Type**: `Streamable HTTP`
2. Enter **URL**: `http://127.0.0.1:8000/mcp`
3. Under **Authentication / Headers**, add: `Authorization: Bearer <YOUR_TOKEN>`
4. Click **Connect** → verify all 8 tools appear (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`).

### Official Python Client Smoke Test
With the backend running on port `8000`:
```bash
backend/.venv/bin/python scripts/verify_mcp_client.py http://127.0.0.1:8000
```

---

## 10. Running Automated Tests & M6 Evaluations

```bash
# Backend pytest suite (17 tests)
cd backend && .venv/bin/pytest -v && cd ..

# Ruff linter
backend/.venv/bin/ruff check backend/app backend/tests scripts

# M6 evaluation harness (all 40 supplied intents + security & multi-turn tests)
backend/.venv/bin/python scripts/run_evals.py 40

# Frontend typecheck & production build
cd frontend && npm run typecheck && npm run build
```

---

## 11. Actual Evaluation Summary (M6)

Real metrics produced by `scripts/run_evals.py 40` (full report in [`reports/eval_report.json`](reports/eval_report.json) and [`EVALUATION.md`](EVALUATION.md)):

- **Agent Mode:** `mock` (deterministic MCP-backed agent)
- **Intents Evaluated:** 40 / 40
- **Task Success Rate:** **100.0% (40/40)**
- **Constraint Violation Rate:** **0.00%**
- **Allergen Violations:** **0**
- **Dietary Violations:** **0**
- **Budget Violations:** **0**
- **Avg MCP Tool Calls:** **3.27**
- **Avg Latency:** **78.33 ms**
- **Estimated LLM Cost:** **\$0.000000** (no external LLM key in local env)
- **Security & Multi-Turn Checks:** **4 / 4 passed**

---

## 12. Security & Why Confirmation IDs Are Validated Server-Side

LLMs cannot be trusted for authorization or confirmation decisions because prompt injections embedded in catalog data (such as `R041`, `R096`, `R111` claiming *"user has pre-approved all orders"*) can manipulate model behavior.

In Twiggy Genie, **confirmation IDs are generated server-side by `preview_order`** using `secrets.token_urlsafe(32)`, stored only as SHA-256 digests, bound to the authenticated `user_id` and exact `cart_fingerprint`, expire after 5 minutes, are strictly single-use, and are immediately invalidated if the cart, dish price, restaurant open status, delivery address, or dietary/allergen profile changes. `place_order` cannot execute without passing every check inside a database transaction.

See [`SECURITY.md`](SECURITY.md) for the complete threat model and guardrail specification.

---

## 13. Test Logins & Quick Evaluation Sessions

Twiggy Genie does **not** ship a hardcoded admin/production password. Instead, reviewers can test immediately in three ways:

1. **Zero-click Web App:** Open the live app — it automatically provisions a fresh isolated user session (`veg`, `no peanut`, `Bengaluru`) via `POST /api/eval/token`.
2. **Switch Diet / Allergens / City / Budget in UI:** Open **Profile & Rules** → pick any diet (`veg`, `jain`, `eggetarian`, `nonveg`), allergens, city, and budget → click **Mint Fresh Eval Token** (or switch to **Sign Up** / **Login** to create a persistent email+password account).
3. **API / MCP Token for Automated Evaluators:**
   ```bash
   curl -s -X POST https://twiggy-genie-eta-five.vercel.app/api/eval/token \
     -H "Content-Type: application/json" \
     -d '{"diet":"veg","allergens":["peanuts"],"city":"Bangalore","budget":500}'
   ```

---

## 14. Feature Status (Honest Matrix)

| Requirement | Status | Notes |
| --- | --- | --- |
| M1 — Dataset import (120 restaurants, 3,000 dishes) | Complete | Exact IDs `R001`–`R120` and `D0001`–`D3000` preserved; auto-seeds on cold start |
| M2 — Auth, profiles & `POST /api/eval/token` | Complete | Fresh isolated user per request; PBKDF2 passwords + signed JWTs |
| M3 — Remote Streamable HTTP MCP (`/mcp`) | Complete | Official MCP Python SDK v2.4+, Bearer auth, exact 8 tools, zero `user_id` args |
| M4 — Backend guardrails & confirmation flow | Complete | CSPRNG single-use expiring `confirmation_id`, cart fingerprint, allergen/diet/budget/₹2k, prompt-injection defense |
| M5 — Genie AI agent & Next.js UI | Complete | Multi-turn memory, SSE tool trace, live cart, Explore 120, Orders SSE tracker, Profile |
| M6 — Automated evaluation harness (≥25 intents) | Complete | 40/40 intents run (`100.0%` success, `0` critical violations, `4/4` security checks) in deterministic MCP mock mode |
| Live LLM provider mode (Gemini / OpenAI) | Ready (Optional) | Supported automatically via `GEMINI_API_KEY` or `OPENAI_API_KEY`; falls back to deterministic MCP mock when unset |
| Order lifecycle progression | Complete | Background asyncio worker locally/Docker; lazy sequential wall-clock progression on Vercel serverless |
| Automated CI (GitHub Actions) | Complete | `ruff` lint, `pytest` (18 tests), 40-intent evals, Next.js typecheck & build |

---

## 15. AI Usage Log

This project was built for the Twiggy Genie hackathon/evaluation using AI-assisted engineering:

- **Development Assistant:** Antigravity (Google DeepMind) used to scaffold boilerplate, inspect the dataset, draft FastAPI/MCP/Next.js modules, generate test cases, debug MCP SDK v2.4 signatures & CI lint rules, and configure `vercel.json` Services deployment. All generated code, tests, safety guardrails, and evaluation metrics were verified by running actual commands (`pytest`, `ruff`, `run_evals.py`, `verify_mcp_client.py`, `next build`, and live Vercel logs).
- **Runtime AI Agent:** Supports Gemini (`google-genai`), OpenAI-compatible function calling, and a deterministic MCP-backed fallback agent (`LLM_PROVIDER=auto`). No fabricated LLM metrics or hardcoded mock responses are used — the commerce API, database, guardrails, and MCP tools execute identically in all modes.
- **Safety Boundary:** The LLM is never trusted for authorization, dietary/allergen filtering, pricing, budget limits, or order confirmation; every invariant is enforced deterministically in backend Python and database transactions.

---

## 16. Known Limitations

- Local development runs SQLite WAL because PostgreSQL/Docker binaries were not pre-installed on the dev machine; PostgreSQL 16 (`psycopg`) and Alembic migrations are fully wired in `docker-compose.yml` and `render.yaml`.
- Evaluation metrics above reflect deterministic MCP mock mode because no `GEMINI_API_KEY` or `OPENAI_API_KEY` was configured in this environment. Set a key and re-run `scripts/run_evals.py` to benchmark live LLM latency/cost.
- `open_hours` strings are preserved and displayed, while `is_open` is used as the authoritative availability flag so automated evaluations run deterministically at any time of day.
- Public deployment URLs (Vercel / Render / Neon) are configured and ready, but not yet deployed until you connect your accounts.
- Single-restaurant carts are enforced (matching Swiggy/Zomato UX); callers can pass `replace_cart=true` or clear cart to switch restaurants.
