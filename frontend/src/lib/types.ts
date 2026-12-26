export type DietType = "veg" | "nonveg" | "jain" | "eggetarian";

export const SUPPORTED_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export const SUPPORTED_ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
] as const;

export const SUPPORTED_CUISINES = [
  "South Indian",
  "North Indian",
  "Biryani",
  "Chinese",
  "Street Food",
  "Healthy",
  "Seafood",
  "Desserts",
] as const;

export interface Address {
  id: string;
  label: string;
  line1: string;
  area: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
  is_default: boolean;
}

export interface Preferences {
  default_spice_level: number | null;
  preferred_cuisines: string[];
  max_eta_minutes: number | null;
  avoid_cross_contamination: boolean;
  notes: string | null;
}

export interface UserProfile {
  user_id: string;
  email: string;
  full_name: string;
  is_eval_user: boolean;
  diet: DietType;
  allergens: string[];
  city: string;
  budget: number | null;
  preferences: Preferences;
  default_address: Address | null;
  addresses: Address[];
}

export interface Dish {
  id: string;
  restaurant_id: string;
  restaurant_name?: string | null;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  allergens_known?: boolean;
  price: number;
  prep_minutes: number;
  rating: number;
  is_available?: boolean;
  eta_minutes?: number | null;
  safe_for_user?: boolean;
  safety_reasons?: string[];
}

export interface RestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  description_untrusted_warning: boolean;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km?: number | null;
  eta_minutes?: number | null;
  matching_dishes: Dish[];
}

export interface RestaurantMenu {
  restaurant: RestaurantSummary;
  dishes: Dish[];
  total_dishes: number;
  filtered_out_unsafe_count: number;
}

export interface CartItem {
  id: string;
  dish_id: string;
  dish_name: string;
  restaurant_id: string;
  restaurant_name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  current_price: number;
  quantity: number;
  line_total: number;
  prep_minutes: number;
}

export interface Cart {
  cart_id: string;
  version: number;
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_city: string | null;
  restaurant_is_open: boolean | null;
  items: CartItem[];
  item_count: number;
  subtotal: number;
  gst_rate: number;
  gst_amount: number;
  delivery_fee: number;
  platform_fee: number;
  grand_total: number;
  eta_minutes: number | null;
  distance_km: number | null;
  exceeds_budget: boolean;
  user_budget: number | null;
  requires_high_value_reconfirmation: boolean;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  expires_in_seconds: number;
  cart: Cart;
  delivery_address: Address;
  delivery_instructions: string | null;
  eta_minutes: number;
  distance_km: number;
  requires_high_value_reconfirmation: boolean;
  high_value_reconfirmed: boolean;
  high_value_threshold: number;
  exceeds_budget: boolean;
  user_budget: number | null;
  warnings: string[];
}

export interface OrderItem {
  id: string;
  dish_id: string;
  dish_name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderStatusEvent {
  from_status: string | null;
  to_status: string;
  reason: string | null;
  actor: string;
  created_at: string;
}

export interface Order {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: "PLACED" | "ACCEPTED" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  subtotal: number;
  gst_amount: number;
  delivery_fee: number;
  platform_fee: number;
  grand_total: number;
  eta_minutes: number;
  distance_km: number;
  delivery_address: Record<string, unknown>;
  delivery_instructions: string | null;
  estimated_delivery_at: string;
  created_at: string;
  updated_at: string;
  can_cancel: boolean;
  items: OrderItem[];
  history: OrderStatusEvent[];
}

export interface ToolTraceStep {
  tool: string;
  arguments: Record<string, unknown>;
  ok: boolean;
  data?: Record<string, unknown>;
  error?: { error?: string; message?: string; details?: Record<string, unknown> };
  latency_ms?: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  tool_trace: ToolTraceStep[];
  payload?: {
    restaurants?: RestaurantSummary[];
    dishes?: Dish[];
    cart?: Cart;
    preview?: OrderPreview;
    order?: Order;
    awaiting_confirmation?: boolean;
    awaiting_high_value_reconfirmation?: boolean;
    confirmation_id?: string | null;
    llm_mode?: string;
    ignored_injection?: boolean;
  };
  created_at?: string;
  streaming?: boolean;
}

export interface ConversationSummary {
  id: string;
  title: string;
  updated_at: string;
  message_count: number;
}
