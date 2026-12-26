"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import type { Cart, OrderPreview } from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";
import { Badge, DietIcon } from "./ui/Badges";

export function CartPanel({
  cart,
  preview,
  busy,
  onUpdateQty,
  onRemoveItem,
  onClear,
  onPreview,
  onConfirmOrder,
  onConfirmHighValue,
  onCancelPreview,
}: {
  cart: Cart | null;
  preview: OrderPreview | null;
  busy: boolean;
  onUpdateQty: (itemId: string, qty: number) => void;
  onRemoveItem: (itemId: string) => void;
  onClear: () => void;
  onPreview: (instructions: string) => void;
  onConfirmOrder: (confirmationId: string) => void;
  onConfirmHighValue: () => void;
  onCancelPreview: () => void;
}) {
  const [instructions, setInstructions] = useState("");
  const isEmpty = !cart || cart.items.length === 0;

  const budgetPct =
    cart && cart.user_budget
      ? Math.min(100, Math.round((cart.grand_total / cart.user_budget) * 100))
      : 0;

  return (
    <aside className="flex h-full w-full flex-col border-l border-[#E6E6E9] bg-white">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E6E6E9] px-5">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-[#09090B]" />
          <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-[#09090B]">Cart</h2>
          {!isEmpty && (
            <span className="rounded-full bg-[#F4F4F5] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#3F3F46] tabular-nums">
              {cart.item_count}
            </span>
          )}
        </div>
        {!isEmpty && (
          <button
            type="button"
            disabled={busy}
            onClick={onClear}
            className="text-[11.5px] font-medium text-[#71717A] transition hover:text-red-600 focus-visible:outline-none"
          >
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {isEmpty ? (
          <div className="flex h-full flex-col items-center justify-center py-12 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#E6E6E9] bg-[#FAFAFA] text-[#A1A1AA]">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <p className="text-[13px] font-semibold tracking-[-0.01em] text-[#09090B]">
              No items yet
            </p>
            <p className="mt-1 max-w-[205px] text-[12px] leading-relaxed text-[#71717A]">
              Ask Genie to pick a safe meal or add dishes directly from Explore.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Restaurant Context Card */}
            <div className="rounded-xl border border-[#E6E6E9] bg-[#FAFAFA] p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-semibold tracking-[-0.01em] text-[#09090B]">
                    {cart.restaurant_name}
                  </p>
                  <p className="text-[11px] text-[#71717A]">{cart.restaurant_city}</p>
                </div>
                <Badge variant={cart.restaurant_is_open ? "safe" : "danger"}>
                  {cart.restaurant_is_open ? "Open" : "Closed"}
                </Badge>
              </div>
              {cart.eta_minutes && (
                <div className="mt-2 flex items-center gap-3 text-[11px] text-[#52525B] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-[#E5481A]" />~{cart.eta_minutes} min
                  </span>
                  {cart.distance_km !== null && (
                    <span className="inline-flex items-center gap-1 text-[#71717A]">
                      <MapPin className="h-3 w-3" />
                      {cart.distance_km} km
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Items */}
            <div className="divide-y divide-[#F1F1F3] rounded-xl border border-[#E6E6E9] bg-white px-3">
              <AnimatePresence initial={false}>
                {cart.items.map((item) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.16 }}
                    className="py-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2">
                        <div className="mt-0.5 shrink-0">
                          <DietIcon vegType={item.veg_type} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium text-[#09090B]">
                            {item.dish_name}
                          </p>
                          <p className="text-[11px] text-[#71717A] tabular-nums">
                            {formatINR(item.current_price)} each
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRemoveItem(item.id)}
                        className="rounded-md p-1 text-[#A1A1AA] transition hover:bg-red-50 hover:text-red-600"
                        aria-label={`Remove ${item.dish_name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg border border-[#E4E4E7] bg-[#FAFAFA]">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onUpdateQty(item.id, item.quantity - 1)}
                          className="px-2 py-1 text-[#52525B] transition hover:text-[#09090B]"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[24px] text-center font-mono text-[11.5px] font-semibold text-[#09090B] tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onUpdateQty(item.id, item.quantity + 1)}
                          className="px-2 py-1 text-[#52525B] transition hover:text-[#09090B]"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="text-[12.5px] font-semibold text-[#09090B] tabular-nums">
                        {formatINR(item.line_total)}
                      </span>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {/* Delivery Instructions */}
            <div>
              <label
                htmlFor="cart-instructions"
                className="mb-1.5 block text-[11px] font-medium text-[#52525B]"
              >
                Delivery note
              </label>
              <input
                id="cart-instructions"
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Ring bell, no cutlery…"
                className="w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-[12px] text-[#09090B] placeholder:text-[#A1A1AA] outline-none transition focus:border-[#09090B] focus:bg-white"
              />
            </div>

            {/* Receipt Summary */}
            <div className="space-y-2 rounded-xl border border-[#E6E6E9] bg-[#FAFAFA] p-3.5 text-[12px] tabular-nums">
              <div className="flex justify-between text-[#52525B]">
                <span>Subtotal</span>
                <span>{formatINR(cart.subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#52525B]">
                <span>GST ({Math.round(cart.gst_rate * 100)}%)</span>
                <span>{formatINR(cart.gst_amount)}</span>
              </div>
              <div className="flex justify-between text-[#52525B]">
                <span>Delivery</span>
                <span>{formatINR(cart.delivery_fee)}</span>
              </div>
              <div className="flex justify-between text-[#52525B]">
                <span>Platform fee</span>
                <span>{formatINR(cart.platform_fee)}</span>
              </div>
              <div className="flex justify-between border-t border-[#E4E4E7] pt-2.5 text-[13.5px] font-semibold text-[#09090B]">
                <span>Total</span>
                <span>{formatINR(cart.grand_total)}</span>
              </div>
            </div>

            {/* Budget Utilization Bar */}
            {cart.user_budget !== null && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] font-medium tabular-nums">
                  <span className={cart.exceeds_budget ? "text-red-600" : "text-[#52525B]"}>
                    Budget cap: {formatINR(cart.user_budget)}
                  </span>
                  <span className={cart.exceeds_budget ? "font-semibold text-red-600" : "text-emerald-700"}>
                    {budgetPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECECEF]">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      cart.exceeds_budget ? "bg-red-500" : budgetPct > 80 ? "bg-amber-500" : "bg-emerald-500"
                    )}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              </div>
            )}

            {cart.exceeds_budget && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] text-red-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Exceeds your {formatINR(cart.user_budget || 0)} budget. Adjust items or raise the cap
                  in Safety &amp; Profile.
                </span>
              </div>
            )}

            {cart.requires_high_value_reconfirmation && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>Above ₹2,000 — requires an explicit second confirmation.</span>
              </div>
            )}

            {/* Active Confirmation Box */}
            {preview && (
              <div className="rounded-xl border border-[#FAD4C7] bg-[#FEF3EF]/70 p-3.5">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#09090B]">
                  <Lock className="h-3.5 w-3.5 text-[#E5481A]" />
                  Ready to confirm
                </div>
                <p className="mt-1 truncate font-mono text-[10px] text-[#71717A]" title={preview.confirmation_id}>
                  {preview.confirmation_id}
                </p>
                <p className="mt-1 text-[11px] text-[#52525B]">
                  {preview.delivery_address.line1}, {preview.delivery_address.city}
                </p>
                <div className="mt-3 flex gap-2">
                  {preview.requires_high_value_reconfirmation && !preview.high_value_reconfirmed ? (
                    <button
                      type="button"
                      disabled={busy || preview.exceeds_budget}
                      onClick={onConfirmHighValue}
                      className="flex-1 rounded-lg bg-amber-600 px-3 py-2 text-[12px] font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Confirm &gt; ₹2k
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || preview.exceeds_budget}
                      onClick={() => onConfirmOrder(preview.confirmation_id)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#E5481A] px-3 py-2 text-[12px] font-semibold text-white transition hover:bg-[#CC3C12] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Place order
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onCancelPreview}
                    className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[12px] font-medium text-[#52525B] hover:bg-[#F4F4F5]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {!isEmpty && !preview && (
        <div className="shrink-0 border-t border-[#E6E6E9] bg-white p-4">
          <button
            type="button"
            disabled={busy || !cart.restaurant_is_open}
            onClick={() => onPreview(instructions)}
            className="w-full rounded-lg bg-[#09090B] px-4 py-2.5 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#E5481A] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
          >
            Preview order · {formatINR(cart.grand_total)}
          </button>
          <p className="mt-2 text-center text-[10.5px] text-[#A1A1AA]">
            Mints a single-use CSPRNG confirmation token
          </p>
        </div>
      )}
    </aside>
  );
}
