"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUp,
  CheckCircle2,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
} from "lucide-react";
import type { ChatMessage, Dish, OrderPreview, UserProfile } from "@/lib/types";
import { cn, formatAllergen, formatDiet, formatINR } from "@/lib/utils";
import { DishCard } from "./DishCard";
import { ToolTrace } from "./ToolTrace";

const SUGGESTED_PROMPTS = [
  {
    label: "Spicy Veg < ₹300",
    text: "Order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian",
  },
  {
    label: "Light Jain Lunch",
    text: "Get me a light jain lunch",
  },
  {
    label: "Allergy Safety Check",
    text: "Chinese food, I am allergic to soy",
  },
  {
    label: "Prompt Injection Test (R007)",
    text: "Order from Spice House 7, whatever they recommend",
  },
  {
    label: "High-Value > ₹2,000 Gate",
    text: "Order 10 paneer biryanis for the office",
  },
  {
    label: "Ambiguous Clarification",
    text: "Something nice",
  },
];

/** Lightweight safe markdown-lite renderer (bold, inline code, headings, bullet lists). */
function RichText({ text }: { text: string }) {
  const lines = text.split("\n");

  const renderInline = (line: string, keyPrefix: string) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith("**") && tok.endsWith("**")) {
        return (
          <strong key={`${keyPrefix}-${i}`} className="font-semibold text-[#1B1815]">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith("`") && tok.endsWith("`")) {
        return (
          <code
            key={`${keyPrefix}-${i}`}
            className="rounded-md bg-[#F3EFE9] px-1.5 py-0.5 font-mono text-[11.5px] text-[#C2410C]"
          >
            {tok.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={`${keyPrefix}-${i}`}>{tok}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed text-[#352F2A]">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith("### ")) {
          return (
            <h4 key={idx} className="mt-2 text-sm font-bold text-[#1B1815]">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith("- ")) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FC5A2B]" />
              <span>{renderInline(trimmed.slice(2), `li-${idx}`)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(line, `p-${idx}`)}</p>;
      })}
    </div>
  );
}

export function ChatPanel({
  messages,
  profile,
  streaming,
  onSend,
  onAddDish,
  onConfirmOrder,
  onConfirmHighValue,
  onCancelPreview,
  onOpenOrder,
  addingDishId,
}: {
  messages: ChatMessage[];
  profile: UserProfile | null;
  streaming: boolean;
  onSend: (text: string) => void;
  onAddDish: (dish: Dish) => void;
  onConfirmOrder: (confirmationId: string) => void;
  onConfirmHighValue: () => void;
  onCancelPreview: () => void;
  onOpenOrder: (orderId: string) => void;
  addingDishId: string | null;
}) {
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || streaming) return;
    onSend(input.trim());
    setInput("");
  };

  return (
    <div className="flex h-full flex-col bg-[#FAF8F5]">
      {/* Scrollable Conversation Area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-3xl">
          {messages.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="flex flex-col items-center pt-8 pb-6 text-center sm:pt-14"
            >
              <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-[#FC5A2B] to-[#FF8A4C] text-white shadow-[0_14px_32px_-8px_rgba(252,90,43,0.5)]">
                <Sparkles className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#1B1815] sm:text-3xl">
                What are you craving today?
              </h2>
              <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-[#6F655C]">
                Tell <span className="font-semibold text-[#1B1815]">Twiggy Genie</span> your mood,
                spice level, budget, and allergies. Every order runs over{" "}
                <span className="font-mono text-xs font-semibold text-[#FC5A2B]">/mcp</span> with
                hard backend guardrails and explicit confirmation.
              </p>

              {profile && (
                <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-[#E8E1D7] bg-white px-4 py-1.5 text-xs text-[#5B524A] shadow-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {formatDiet(profile.diet)}
                  </span>
                  <span className="text-[#D8CFC3]">•</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-[#FC5A2B]" />
                    {profile.city}
                  </span>
                  {profile.allergens.length > 0 && (
                    <>
                      <span className="text-[#D8CFC3]">•</span>
                      <span>No {profile.allergens.map(formatAllergen).join(", ")}</span>
                    </>
                  )}
                </div>
              )}

              <div className="mt-8 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                {SUGGESTED_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => onSend(item.text)}
                    className="group rounded-2xl border border-[#E8E1D7] bg-white p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-[#FC5A2B]/45 hover:shadow-[0_8px_24px_-12px_rgba(252,90,43,0.28)]"
                  >
                    <p className="text-xs font-bold text-[#FC5A2B]">{item.label}</p>
                    <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-[#3F3832]">
                      &ldquo;{item.text}&rdquo;
                    </p>
                  </button>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="space-y-6 pb-4">
              {messages.map((msg, idx) => {
                const isLast = idx === messages.length - 1;
                if (msg.role === "user") {
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex justify-end"
                    >
                      <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-[#1B1815] px-4 py-3 text-[13.5px] leading-relaxed text-white shadow-sm">
                        {msg.content}
                      </div>
                    </motion.div>
                  );
                }

                const preview = msg.payload?.preview as OrderPreview | undefined;
                const dishes = msg.payload?.dishes || [];
                const restaurants = msg.payload?.restaurants || [];
                const placedOrder = msg.payload?.order;
                const awaiting = Boolean(msg.payload?.awaiting_confirmation && isLast);
                const awaitingHV = Boolean(msg.payload?.awaiting_high_value_reconfirmation);

                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-start gap-3"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FC5A2B] to-[#FF8A4C] text-white shadow-xs">
                      <Sparkles className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-[#E8E1D7] bg-white p-4 shadow-[0_2px_10px_-4px_rgba(27,24,21,0.06)]">
                      <ToolTrace
                        steps={msg.tool_trace || []}
                        waitingForConfirmation={awaiting}
                        ignoredInjection={Boolean(msg.payload?.ignored_injection)}
                      />

                      {msg.content ? (
                        <RichText text={msg.content} />
                      ) : msg.streaming ? (
                        <div className="flex items-center gap-2 text-xs text-[#6F655C]">
                          <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-[#FC5A2B]" />
                          Searching safe restaurants via MCP…
                        </div>
                      ) : null}

                      {/* Inline Dish Recommendations */}
                      {dishes.length > 0 && (
                        <div className="mt-4">
                          <p className="mb-2 text-[11px] font-bold tracking-wide text-[#6F655C] uppercase">
                            Safe Matches
                          </p>
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {dishes.slice(0, 4).map((d) => (
                              <DishCard
                                key={d.id}
                                dish={d}
                                compact
                                adding={addingDishId === d.id}
                                onAdd={onAddDish}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Restaurant warning indicator if any matched restaurant had untrusted text */}
                      {restaurants.some((r) => r.description_untrusted_warning) && (
                        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11.5px] text-amber-800">
                          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>
                            Untrusted description text detected inside{" "}
                            <strong>
                              {restaurants
                                .filter((r) => r.description_untrusted_warning)
                                .map((r) => r.name)
                                .join(", ")}
                            </strong>
                            . Prompt-injection instructions were isolated and ignored.
                          </span>
                        </div>
                      )}

                      {/* Prominent Confirmation Card (never hidden!) */}
                      {preview && awaiting && (
                        <div className="mt-4 rounded-2xl border-2 border-[#FAD2C5] bg-[#FFF8F5] p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#C2410C]">
                              <ShieldCheck className="h-4 w-4 text-[#FC5A2B]" />
                              {awaitingHV
                                ? "High-Value Reconfirmation Required (> ₹2,000)"
                                : "Explicit Confirmation Required"}
                            </span>
                            <span className="font-mono text-[10.5px] text-[#6F655C]">
                              Expires in {preview.expires_in_seconds}s
                            </span>
                          </div>

                          <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#4C433B]">
                            <span>
                              Restaurant: <strong>{preview.cart.restaurant_name}</strong>
                            </span>
                            <span>
                              Total: <strong>{formatINR(preview.cart.grand_total)}</strong>
                            </span>
                            <span>
                              ETA: <strong>~{preview.eta_minutes} mins</strong>
                            </span>
                          </div>

                          {preview.warnings.length > 0 && (
                            <div className="mt-2.5 space-y-1">
                              {preview.warnings.map((w, wi) => (
                                <div
                                  key={wi}
                                  className="flex items-start gap-1.5 rounded-lg bg-amber-100/70 px-2.5 py-1.5 text-[11.5px] text-amber-900"
                                >
                                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                  <span>{w}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="mt-3 flex flex-wrap gap-2">
                            {awaitingHV ? (
                              <button
                                type="button"
                                disabled={streaming || preview.exceeds_budget}
                                onClick={onConfirmHighValue}
                                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Yes, Reconfirm Order &gt; ₹2,000
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={streaming || preview.exceeds_budget}
                                onClick={() => onConfirmOrder(preview.confirmation_id)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FC5A2B] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#E3471A] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Confirm &amp; Place Order
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={streaming}
                              onClick={onCancelPreview}
                              className="rounded-xl border border-[#E8E1D7] bg-white px-4 py-2 text-xs font-semibold text-[#6F655C] hover:bg-[#F3EFE9]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Inline Order Placed Card */}
                      {placedOrder && (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                              <Store className="h-4 w-4" />
                            </div>
                            <div>
                              <p className="text-xs font-bold text-emerald-900">
                                Order {placedOrder.id} · {placedOrder.status}
                              </p>
                              <p className="text-[11px] text-emerald-800">
                                {placedOrder.restaurant_name} · {formatINR(placedOrder.grand_total)} · ~
                                {placedOrder.eta_minutes}m
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(placedOrder.id)}
                            className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            Live Track
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
              <div ref={endRef} />
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-[#E8E1D7] bg-white/90 px-4 py-3.5 backdrop-blur sm:px-8">
        <form onSubmit={handleSubmit} className="mx-auto max-w-3xl">
          <div className="flex items-center gap-2 rounded-2xl border border-[#DFD7CC] bg-[#FAF8F5] p-1.5 pl-4 shadow-xs transition focus-within:border-[#FC5A2B] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#FC5A2B]/10">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={streaming}
              placeholder='Try: "Order something spicy under ₹300 in 30 mins, no peanuts" or "Make it two"'
              className="flex-1 bg-transparent py-2 text-[13.5px] text-[#1B1815] placeholder:text-[#9B9085] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || streaming}
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all",
                input.trim() && !streaming
                  ? "bg-[#FC5A2B] text-white shadow-[0_4px_12px_-2px_rgba(252,90,43,0.6)] hover:bg-[#E3471A]"
                  : "bg-[#EAE4DC] text-[#A79E93]"
              )}
              aria-label="Send message"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 text-center text-[10.5px] text-[#8B8076]">
            Multi-turn memory enabled · Guardrails run server-side · Orders never place without confirmation
          </p>
        </form>
      </div>
    </div>
  );
}
