# Twiggy Genie — API & MCP Reference

Base URL (local): `http://127.0.0.1:8000`
MCP Endpoint: `http://127.0.0.1:8000/mcp` (Streamable HTTP, `Authorization: Bearer <token>`)

## Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health`, `/api/health` | Public | Returns service health, `llm_mode`, seeded restaurant/dish counts, and MCP endpoint. |

## Authentication & Mandatory Evaluation Contract

### `POST /api/eval/token`
Creates a **fresh isolated user** for every valid request and returns a cryptographically signed Bearer JWT compatible with both REST and MCP (`/mcp`).

Request:
```json
{
  "diet": "veg",
  "allergens": ["peanuts"],
  "city": "Bangalore",
  "budget": 500
}
```
- Supported `diet`: `veg`, `jain`, `eggetarian`, `nonveg`
- Supported `city`: `Bengaluru` (alias: `Bangalore`), `Mumbai` (`Bombay`), `Delhi` (`New Delhi`), `Hyderabad`, `Chennai`, `Pune`
- `allergens`: optional array (aliases normalized, e.g. `peanuts` -> `peanut`, `tree_nuts` -> `tree_nut`)
- `budget`: optional positive integer (INR)

Response (`200 OK`):
```json
{
  "token": "<signed-jwt-bearer-token>",
  "user_id": "usr_...",
  "expires_at": "2026-12-25T18:00:00Z",
  "profile": {
    "diet": "veg",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500
  }
}
```

### Standard Auth
- `POST /api/auth/signup` — create account with email, password (8+ chars), profile
- `POST /api/auth/login` — authenticate with email & password

## Profile, Preferences & Addresses (Bearer Auth)

- `GET /api/profile` — full profile, preferences, and saved addresses
- `PATCH /api/profile` — update `full_name`, `diet`, `allergens`, `city`, `budget`, `clear_budget`, `preferences`
- `GET /api/addresses` — list user addresses
- `POST /api/addresses` — add address
- `DELETE /api/addresses/{id}` — delete address (last address protected)

## Catalog & Search (Optional Bearer Auth; auto-applies profile safety when authenticated)

- `GET /api/restaurants?city=&cuisine=&min_rating=&open_only=&q=` — browse restaurants
- `GET /api/restaurants/{id}` — restaurant detail + ETA
- `GET /api/restaurants/{id}/menu?safe_only=false` — complete menu with `safe_for_user` and `safety_reasons`
- `GET /api/search?city=&cuisine=&diet=&max_price=&min_rating=&max_eta_minutes=&spice_level=&allergens=&q=` — multi-criteria safety-first search (closed restaurants excluded by default)

## Cart (Bearer Auth, strict user isolation)

- `GET /api/cart` — view cart with itemized GST (5%), delivery (₹25), platform (₹5), grand total, ETA, budget status
- `POST /api/cart/items` — `{ "dish_id": "D0001", "quantity": 1, "replace_cart": false }`
- `PATCH /api/cart/items/{id}` — `{ "quantity": 2 }` (`0` removes item)
- `DELETE /api/cart/items/{id}` — remove line item
- `DELETE /api/cart` — clear cart

## Orders & Two-Phase Confirmation (Bearer Auth)

- `POST /api/orders/preview` — `{ "delivery_instructions": "...", "address_id": null, "confirm_high_value": false }` -> returns CSPRNG `confirmation_id`, expiry, pricing, ETA, and warnings
- `POST /api/orders` — `{ "confirmation_id": "cfm_..." }` -> atomic placement after full revalidation
- `GET /api/orders` — list user's orders
- `GET /api/orders/{id}` — order detail & transition history
- `POST /api/orders/{id}/cancel` — cancel (permitted in `PLACED` and `ACCEPTED` only)
- `GET /api/orders/{id}/stream` — live SSE order status stream

## Genie AI Agent Chat (Bearer Auth)

- `POST /api/chat` — SSE stream (`meta`, `tool_call`, `token`, `cart_update`, `payload`, `confirmation_required`, `order_placed`, `done`)
- `GET /api/conversations` — list user's saved conversations
- `GET /api/conversations/{id}` — conversation messages, tool traces, and state

## Remote MCP Tools (`/mcp`)

All tools require `Authorization: Bearer <token>` and accept **no `user_id` parameter**:

| Tool | Inputs | Output |
| --- | --- | --- |
| `search_restaurants` | `city?`, `cuisine?`, `diet?`, `max_price?`, `min_rating?`, `max_eta_minutes?`, `spice_level?`, `allergens?`, `query?`, `max_spice_level?` | Matching open restaurants & safe dishes with prices, ratings, ETA |
| `get_menu` | `restaurant_id` | Restaurant details, full menu, dietary/allergen metadata, `safe_for_user` |
| `add_to_cart` | `dish_id`, `quantity=1`, `replace_cart=false` | Updated cart, `item_subtotal`, `cart_total` |
| `view_cart` | *(none)* | Items, quantities, prices, subtotal, GST, fees, grand total |
| `preview_order` | `delivery_instructions?`, `confirm_high_value=false` | Cart summary, address, final total, ETA, `confirmation_id`, `expires_at`, warnings |
| `place_order` | `confirmation_id` | `order_id`, `status`, full immutable order summary |
| `track_order` | `order_id` | Current status, status history, ETA, `can_cancel` |
| `cancel_order` | `order_id` | `cancelled`, `order_id`, `updated_status`, order |
