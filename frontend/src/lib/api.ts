import type {
  Address,
  Cart,
  ConversationSummary,
  DietType,
  Order,
  OrderPreview,
  RestaurantMenu,
  RestaurantSummary,
  ToolTraceStep,
  UserProfile,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL !== undefined
    ? process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "")
    : process.env.NODE_ENV === "production"
      ? ""
      : "http://127.0.0.1:8000";

const TOKEN_STORAGE_KEY = "twiggy_genie_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code = "ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  tokenOverride?: string | null
): Promise<T> {
  const token = tokenOverride !== undefined ? tokenOverride : getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const resp = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });
  if (resp.status === 204) {
    return undefined as T;
  }
  const text = await resp.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { message: text };
  }
  if (!resp.ok) {
    const msg =
      (json.message as string) ||
      (json.detail as string) ||
      `Request failed (${resp.status})`;
    throw new ApiError(msg, resp.status, (json.error as string) || "ERROR");
  }
  return json as unknown as T;
}

export async function createEvalToken(params: {
  diet: DietType;
  allergens: string[];
  city: string;
  budget?: number | null;
}): Promise<{ token: string; user_id: string; profile: UserProfile }> {
  return apiFetch(
    "/api/eval/token",
    {
      method: "POST",
      body: JSON.stringify({
        diet: params.diet,
        allergens: params.allergens,
        city: params.city,
        budget: params.budget || null,
      }),
    },
    null
  );
}

export async function signupUser(params: {
  email: string;
  password: string;
  full_name: string;
  diet: DietType;
  allergens: string[];
  city: string;
  budget?: number | null;
}): Promise<{ token: string; profile: UserProfile }> {
  return apiFetch("/api/auth/signup", { method: "POST", body: JSON.stringify(params) }, null);
}

export async function loginUser(params: {
  email: string;
  password: string;
}): Promise<{ token: string; profile: UserProfile }> {
  return apiFetch("/api/auth/login", { method: "POST", body: JSON.stringify(params) }, null);
}

export async function fetchHealth(): Promise<{
  status: string;
  llm_mode: string;
  restaurants_seeded: number;
  dishes_seeded: number;
  mcp_endpoint: string;
}> {
  return apiFetch("/api/health", {}, null);
}

export async function fetchProfile(): Promise<UserProfile> {
  return apiFetch("/api/profile");
}

export async function updateProfile(payload: Partial<{
  full_name: string;
  diet: DietType;
  allergens: string[];
  city: string;
  budget: number | null;
  clear_budget: boolean;
  preferences: {
    default_spice_level?: number | null;
    preferred_cuisines?: string[];
    max_eta_minutes?: number | null;
    avoid_cross_contamination?: boolean;
    notes?: string | null;
  };
}>): Promise<UserProfile> {
  return apiFetch("/api/profile", { method: "PATCH", body: JSON.stringify(payload) });
}

export async function addAddress(payload: {
  label: string;
  line1: string;
  area: string;
  city: string;
  pincode: string;
  is_default: boolean;
}): Promise<Address> {
  return apiFetch("/api/addresses", { method: "POST", body: JSON.stringify(payload) });
}

export async function deleteAddress(addressId: string): Promise<void> {
  return apiFetch(`/api/addresses/${addressId}`, { method: "DELETE" });
}

export async function fetchRestaurants(params: {
  city?: string;
  cuisine?: string;
  min_rating?: number;
  open_only?: boolean;
  q?: string;
}): Promise<RestaurantSummary[]> {
  const qs = new URLSearchParams();
  if (params.city) qs.set("city", params.city);
  if (params.cuisine) qs.set("cuisine", params.cuisine);
  if (params.min_rating) qs.set("min_rating", String(params.min_rating));
  if (params.open_only) qs.set("open_only", "true");
  if (params.q) qs.set("q", params.q);
  const query = qs.toString();
  return apiFetch(`/api/restaurants${query ? `?${query}` : ""}`);
}

export async function fetchRestaurantMenu(restaurantId: string): Promise<RestaurantMenu> {
  return apiFetch(`/api/restaurants/${restaurantId}/menu`);
}

export async function fetchCart(): Promise<Cart> {
  return apiFetch("/api/cart");
}

export async function addToCart(
  dishId: string,
  quantity = 1,
  replaceCart = false
): Promise<Cart> {
  return apiFetch("/api/cart/items", {
    method: "POST",
    body: JSON.stringify({ dish_id: dishId, quantity, replace_cart: replaceCart }),
  });
}

export async function updateCartItemQty(itemId: string, quantity: number): Promise<Cart> {
  return apiFetch(`/api/cart/items/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity }),
  });
}

export async function removeCartItem(itemId: string): Promise<Cart> {
  return apiFetch(`/api/cart/items/${itemId}`, { method: "DELETE" });
}

export async function clearCart(): Promise<Cart> {
  return apiFetch("/api/cart", { method: "DELETE" });
}

export async function previewOrder(
  deliveryInstructions?: string,
  confirmHighValue = false
): Promise<OrderPreview> {
  return apiFetch("/api/orders/preview", {
    method: "POST",
    body: JSON.stringify({
      delivery_instructions: deliveryInstructions || null,
      confirm_high_value: confirmHighValue,
    }),
  });
}

export async function placeOrder(confirmationId: string): Promise<Order> {
  return apiFetch("/api/orders", {
    method: "POST",
    body: JSON.stringify({ confirmation_id: confirmationId }),
  });
}

export async function fetchOrders(): Promise<Order[]> {
  return apiFetch("/api/orders");
}

export async function cancelOrder(orderId: string): Promise<Order> {
  return apiFetch(`/api/orders/${orderId}/cancel`, { method: "POST" });
}

export async function fetchConversations(): Promise<ConversationSummary[]> {
  return apiFetch("/api/conversations");
}

export async function fetchConversation(conversationId: string): Promise<{
  id: string;
  title: string;
  state_json: Record<string, unknown>;
  messages: Array<{
    id: string;
    role: "user" | "assistant";
    content: string;
    tool_trace: ToolTraceStep[];
    payload: Record<string, unknown>;
    created_at: string;
  }>;
}> {
  return apiFetch(`/api/conversations/${conversationId}`);
}

export interface ChatStreamHandlers {
  onMeta?: (data: { conversation_id: string; title: string }) => void;
  onToolCall?: (step: ToolTraceStep) => void;
  onToken?: (delta: string) => void;
  onCartUpdate?: (cart: Cart) => void;
  onPayload?: (payload: Record<string, unknown>) => void;
  onConfirmationRequired?: (data: {
    confirmation_id: string;
    high_value_reconfirmation: boolean;
    preview?: OrderPreview;
  }) => void;
  onOrderPlaced?: (order: Order) => void;
  onDone?: (data: Record<string, unknown>) => void;
}

export async function streamChat(
  body: {
    message: string;
    conversation_id?: string | null;
    confirmation_id?: string | null;
    action?: "message" | "confirm_order" | "confirm_high_value" | "cancel_preview";
  },
  handlers: ChatStreamHandlers
): Promise<void> {
  const token = getStoredToken();
  const resp = await fetch(`${API_BASE}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok || !resp.body) {
    const errText = await resp.text();
    throw new ApiError(errText || `Chat failed (${resp.status})`, resp.status);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const block of parts) {
      if (!block.trim()) continue;
      let event = "message";
      let dataStr = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) {
          event = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataStr += line.slice(5).trim();
        }
      }
      if (!dataStr) continue;
      const parsed = JSON.parse(dataStr);
      if (event === "meta") handlers.onMeta?.(parsed);
      else if (event === "tool_call") handlers.onToolCall?.(parsed);
      else if (event === "token") handlers.onToken?.(parsed.delta || "");
      else if (event === "cart_update") handlers.onCartUpdate?.(parsed);
      else if (event === "payload") handlers.onPayload?.(parsed);
      else if (event === "confirmation_required") handlers.onConfirmationRequired?.(parsed);
      else if (event === "order_placed") handlers.onOrderPlaced?.(parsed);
      else if (event === "done") handlers.onDone?.(parsed);
    }
  }
}
