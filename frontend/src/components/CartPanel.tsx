"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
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
    <aside className="flex h-full w-full flex-col border-l border-white/[0.08] bg-[#0D0B12]/80 backdrop-blur-2xl">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.08] px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#FF642E]/30 bg-[#FF642E]/15 text-[#FF8243]">
            <ShoppingBag className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-[14px] font-bold text-white">Live Bag</h2>
              {!isEmpty && (
                <span className="rounded-full bg-[#FF642E]/20 px-1.5 py-[1px] font-mono text-[10px] font-semibold text-[#FFB088] tabular-nums">
                  {cart.item_count}
                </span>
              )}
            </div>
            <p className="text-[10.5px] text-[#8E8680]">
              {isEmpty ? "Ready to order" : `Snapshot v${cart.version}`}
            </p>
          </div>
        </div>
        {!isEmpty && (
          <button
            type="button"
            disabled={busy}
            onClick={onClear}
            className="text-[11.5px] font-medium text-[#9E9690] transition hover:text-rose-400"
          >
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {isEmpty ? (
          <div className="flex h-full flex-col items-center justify-center py-12 text-center">
            <div className="relative mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/[0.09] bg-white/[0.03]">
              <div className="absolute inset-0 rounded-2xl bg-[#FF642E]/10 blur-xl" />
              <Flame className="relative h-6 w-6 text-[#FF8243]/80" />
            </div>
            <p className="font-display text-[14px] font-semibold text-white">Your bag is empty</p>
            <p className="mt-1.5 max-w-[205px] text-[12px] leading-relaxed text-[#8E8680]">
              Drop a craving in Genie Studio or tap any dish from Explore 120.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Restaurant Context Card */}
            <div className="relative overflow-hidden rounded-xl border border-white/[0.09] bg-gradient-to-br from-[#FF642E]/14 via-white/[0.03] to-violet-950/25 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-display text-[13.5px] font-bold text-white">
                    {cart.restaurant_name}
                  </p>
                  <p className="text-[11px] text-[#A69E96]">{cart.restaurant_city}</p>
                </div>
                <Badge variant={cart.restaurant_is_open ? "safe" : "danger"}>
                  {cart.restaurant_is_open ? "Open" : "Closed"}
                </Badge>
              </div>
              {cart.eta_minutes && (
                <div className="mt-2.5 flex items-center gap-3 text-[11px] text-zinc-300 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-[#FFB020]" />~{cart.eta_minutes} min
                  </span>
                  {cart.distance_km !== null && (
                    <span className="inline-flex items-center gap-1 text-[#9E9690]">
                      <MapPin className="h-3 w-3" />
                      {cart.distance_km} km
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Items */}
            <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-white/[0.025] px-3">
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
                          <p className="truncate text-[12.5px] font-medium text-white">
                            {item.dish_name}
                          </p>
                          <p className="text-[11px] text-[#8E8680] tabular-nums">
                            {formatINR(item.current_price)} each
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRemoveItem(item.id)}
                        className="rounded-md p-1 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                        aria-label={`Remove ${item.dish_name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg border border-white/10 bg-black/35">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onUpdateQty(item.id, item.quantity - 1)}
                          className="px-2 py-1 text-zinc-400 transition hover:text-white"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[24px] text-center font-mono text-[11.5px] font-semibold text-white tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onUpdateQty(item.id, item.quantity + 1)}
                          className="px-2 py-1 text-zinc-400 transition hover:text-white"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="font-display text-[13px] font-semibold text-[#FFB020] tabular-nums">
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
                className="mb-1.5 block text-[11px] font-medium text-[#9E9690]"
              >
                Delivery note
              </label>
              <input
                id="cart-instructions"
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Ring bell, extra chutney…"
                className="w-full rounded-xl border border-white/[0.09] bg-black/35 px-3 py-2 text-[12px] text-white placeholder:text-zinc-600 outline-none transition focus:border-[#FF642E]/60 focus:ring-2 focus:ring-[#FF642E]/15"
              />
            </div>

            {/* Receipt Breakdown */}
            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-black/30 p-3.5 text-[12px] tabular-nums">
              <div className="flex justify-between text-[#A69E96]">
                <span>Subtotal</span>
                <span className="text-zinc-200">{formatINR(cart.subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#A69E96]">
                <span>GST ({Math.round(cart.gst_rate * 100)}%)</span>
                <span className="text-zinc-200">{formatINR(cart.gst_amount)}</span>
              </div>
              <div className="flex justify-between text-[#A69E96]">
                <span>Delivery</span>
                <span className="text-zinc-200">{formatINR(cart.delivery_fee)}</span>
              </div>
              <div className="flex justify-between text-[#A69E96]">
                <span>Platform fee</span>
                <span className="text-zinc-200">{formatINR(cart.platform_fee)}</span>
              </div>
              <div className="flex justify-between border-t border-white/[0.08] pt-2.5 font-display text-[15px] font-bold">
                <span className="text-white">Total</span>
                <span className="text-ember-animated">{formatINR(cart.grand_total)}</span>
              </div>
            </div>

            {/* Budget Utilization Bar */}
            {cart.user_budget !== null && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] font-medium tabular-nums">
                  <span className={cart.exceeds_budget ? "text-rose-300" : "text-[#A69E96]"}>
                    Budget cap: {formatINR(cart.user_budget)}
                  </span>
                  <span className={cart.exceeds_budget ? "font-semibold text-rose-400" : "text-emerald-400"}>
                    {budgetPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      cart.exceeds_budget
                        ? "bg-gradient-to-r from-rose-500 to-red-400"
                        : budgetPct > 80
                          ? "bg-gradient-to-r from-amber-400 to-orange-500"
                          : "bg-gradient-to-r from-emerald-400 to-teal-400"
                    )}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              </div>
            )}

            {cart.exceeds_budget && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2.5 text-[11.5px] text-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span>
                  Exceeds your {formatINR(cart.user_budget || 0)} budget. Adjust items or raise the cap
                  in Safety &amp; Rules.
                </span>
              </div>
            )}

            {cart.requires_high_value_reconfirmation && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2.5 text-[11.5px] text-amber-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>Above ₹2,000 — requires an explicit second confirmation.</span>
              </div>
            )}

            {/* Active Confirmation Box */}
            {preview && (
              <div className="rounded-xl border border-[#FF642E]/45 bg-gradient-to-br from-[#FF642E]/15 via-[#18121B] to-[#121017] p-3.5 shadow-[0_0_24px_-8px_rgba(255,100,46,0.4)]">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-white">
                  <Lock className="h-3.5 w-3.5 text-[#FFB020]" />
                  Ready to confirm
                </div>
                <p
                  className="mt-1 truncate font-mono text-[10px] text-zinc-400"
                  title={preview.confirmation_id}
                >
                  {preview.confirmation_id}
                </p>
                <p className="mt-1 text-[11px] text-zinc-300">
                  {preview.delivery_address.line1}, {preview.delivery_address.city}
                </p>
                <div className="mt-3 flex gap-2">
                  {preview.requires_high_value_reconfirmation && !preview.high_value_reconfirmed ? (
                    <button
                      type="button"
                      disabled={busy || preview.exceeds_budget}
                      onClick={onConfirmHighValue}
                      className="flex-1 rounded-lg bg-amber-500 px-3 py-2 text-[12px] font-bold text-[#0B0706] transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Confirm &gt; ₹2k
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || preview.exceeds_budget}
                      onClick={() => onConfirmOrder(preview.confirmation_id)}
                      className="btn-ember inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12px] font-bold disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Place order
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onCancelPreview}
                    className="rounded-lg border border-white/15 bg-white/[0.05] px-3 py-2 text-[12px] font-medium text-zinc-200 hover:bg-white/10"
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
        <div className="shrink-0 border-t border-white/[0.08] bg-[#0D0B12]/90 p-4">
          <button
            type="button"
            disabled={busy || !cart.restaurant_is_open}
            onClick={() => onPreview(instructions)}
            className="btn-ember w-full rounded-xl px-4 py-3 text-[13px] font-bold tabular-nums disabled:cursor-not-allowed disabled:opacity-45"
          >
            Preview order · {formatINR(cart.grand_total)}
          </button>
          <p className="mt-2 text-center font-mono text-[10px] text-zinc-500">
            Single-use CSPRNG confirmation token
          </p>
        </div>
      )}
    </aside>
  );
}
