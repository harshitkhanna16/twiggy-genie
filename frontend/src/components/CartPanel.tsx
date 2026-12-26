"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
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
    <aside className="flex h-full w-full flex-col border-l border-[#E8E1D7] bg-white">
      <div className="flex items-center justify-between border-b border-[#EFE9E0] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF0EA] text-[#FC5A2B]">
            <ShoppingBag className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#1B1815]">Live Cart</h2>
            <p className="text-[11px] text-[#6F655C]">
              {isEmpty
                ? "Empty"
                : `${cart.item_count} item${cart.item_count > 1 ? "s" : ""} · v${cart.version}`}
            </p>
          </div>
        </div>
        {!isEmpty && (
          <button
            type="button"
            disabled={busy}
            onClick={onClear}
            className="text-xs font-medium text-[#6F655C] transition hover:text-red-600"
          >
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {isEmpty ? (
          <div className="flex h-full flex-col items-center justify-center py-12 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F7F3EE] text-[#B8ADA2]">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-[#1B1815]">Your cart is empty</p>
            <p className="mt-1 max-w-[210px] text-xs leading-relaxed text-[#6F655C]">
              Ask Genie for a dish or browse restaurants to add safe, allergen-checked meals.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#EFE9E0] bg-[#FAF8F5] p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#1B1815]">{cart.restaurant_name}</p>
                  <p className="text-[11px] text-[#6F655C]">{cart.restaurant_city}</p>
                </div>
                <Badge variant={cart.restaurant_is_open ? "safe" : "danger"}>
                  {cart.restaurant_is_open ? "Open" : "Closed"}
                </Badge>
              </div>
              {cart.eta_minutes && (
                <div className="mt-2 flex items-center gap-3 text-[11px] text-[#6F655C]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-[#FC5A2B]" />~{cart.eta_minutes} mins ETA
                  </span>
                  {cart.distance_km !== null && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {cart.distance_km} km
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <AnimatePresence initial={false}>
                {cart.items.map((item) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    className="rounded-xl border border-[#EDE6DC] bg-white p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <div className="mt-0.5">
                          <DietIcon vegType={item.veg_type} />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-[#1B1815]">
                            {item.dish_name}
                          </p>
                          <p className="text-[11px] text-[#6F655C]">
                            {formatINR(item.current_price)} each
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRemoveItem(item.id)}
                        className="rounded-md p-1 text-[#A79E93] hover:bg-red-50 hover:text-red-600"
                        aria-label={`Remove ${item.dish_name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg border border-[#E8E1D7] bg-[#FAF8F5]">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onUpdateQty(item.id, item.quantity - 1)}
                          className="px-2 py-1 text-[#6F655C] hover:text-[#1B1815]"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[24px] text-center font-mono text-xs font-semibold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onUpdateQty(item.id, item.quantity + 1)}
                          className="px-2 py-1 text-[#6F655C] hover:text-[#1B1815]"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="text-xs font-bold text-[#1B1815]">
                        {formatINR(item.line_total)}
                      </span>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#6F655C]">
                Delivery instructions (optional)
              </label>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g. Ring bell, no cutlery"
                className="w-full rounded-xl border border-[#E8E1D7] bg-[#FAF8F5] px-3 py-2 text-xs outline-none transition focus:border-[#FC5A2B] focus:bg-white"
              />
            </div>

            {/* Pricing Breakdown */}
            <div className="space-y-1.5 rounded-xl border border-[#EDE6DC] bg-[#FAF8F5] p-3 text-xs">
              <div className="flex justify-between text-[#6F655C]">
                <span>Subtotal</span>
                <span>{formatINR(cart.subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#6F655C]">
                <span>GST ({Math.round(cart.gst_rate * 100)}%)</span>
                <span>{formatINR(cart.gst_amount)}</span>
              </div>
              <div className="flex justify-between text-[#6F655C]">
                <span>Delivery fee</span>
                <span>{formatINR(cart.delivery_fee)}</span>
              </div>
              <div className="flex justify-between text-[#6F655C]">
                <span>Platform fee</span>
                <span>{formatINR(cart.platform_fee)}</span>
              </div>
              <div className="flex justify-between border-t border-[#E5DDD2] pt-2 text-sm font-bold text-[#1B1815]">
                <span>Grand Total</span>
                <span>{formatINR(cart.grand_total)}</span>
              </div>
            </div>

            {/* Budget Meter */}
            {cart.user_budget !== null && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-medium">
                  <span className={cart.exceeds_budget ? "text-red-600" : "text-[#6F655C]"}>
                    Saved budget: {formatINR(cart.user_budget)}
                  </span>
                  <span className={cart.exceeds_budget ? "font-bold text-red-600" : "text-emerald-700"}>
                    {budgetPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFE9E0]">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      cart.exceeds_budget ? "bg-red-500" : "bg-emerald-500"
                    )}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              </div>
            )}

            {cart.exceeds_budget && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-[11px] text-red-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Grand total exceeds your saved budget ({formatINR(cart.user_budget || 0)}). Remove
                  items or update budget in Profile to place order.
                </span>
              </div>
            )}

            {cart.requires_high_value_reconfirmation && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  High-value order (&gt; ₹2,000). A second explicit confirmation is required before
                  placing.
                </span>
              </div>
            )}

            {/* Active Confirmation Preview Card */}
            {preview && (
              <div className="rounded-xl border border-[#FAD2C5] bg-[#FFF8F5] p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#C2410C]">
                  <ShieldCheck className="h-4 w-4 text-[#FC5A2B]" />
                  Awaiting Confirmation
                </div>
                <p className="mt-1 font-mono text-[10px] break-all text-[#6F655C]">
                  ID: {preview.confirmation_id}
                </p>
                <p className="mt-1 text-[11px] text-[#6F655C]">
                  Deliver to: {preview.delivery_address.line1}, {preview.delivery_address.city}
                </p>
                <div className="mt-2.5 flex gap-2">
                  {preview.requires_high_value_reconfirmation && !preview.high_value_reconfirmed ? (
                    <button
                      type="button"
                      disabled={busy || preview.exceeds_budget}
                      onClick={onConfirmHighValue}
                      className="flex-1 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Confirm &gt; ₹2,000
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || preview.exceeds_budget}
                      onClick={() => onConfirmOrder(preview.confirmation_id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#FC5A2B] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#E3471A] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Place Order
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onCancelPreview}
                    className="rounded-xl border border-[#E8E1D7] bg-white px-3 py-2 text-xs font-medium text-[#6F655C] hover:bg-[#F3EFE9]"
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
        <div className="border-t border-[#EFE9E0] bg-white p-4">
          <button
            type="button"
            disabled={busy || !cart.restaurant_is_open}
            onClick={() => onPreview(instructions)}
            className="w-full rounded-xl bg-[#FC5A2B] px-4 py-3 text-sm font-bold text-white shadow-[0_6px_18px_-6px_rgba(252,90,43,0.65)] transition hover:bg-[#E3471A] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Preview Order · {formatINR(cart.grand_total)}
          </button>
          <p className="mt-2 text-center text-[10.5px] text-[#8B8076]">
            Issues a single-use cryptographic confirmation ID before checkout
          </p>
        </div>
      )}
    </aside>
  );
}
