"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  Flame,
  HelpCircle,
  Leaf,
  Lock,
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

const BENTO_PROMPTS = [
  {
    id: "spicy",
    tag: "Constrained Order",
    label: "Spicy veg under ₹300 in 30m",
    text: "Order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian",
    icon: <Flame className="h-4 w-4 text-[#E5481A]" />,
    span: "sm:col-span-2",
  },
  {
    id: "jain",
    tag: "Strict Diet",
    label: "Light Jain lunch",
    text: "Get me a light jain lunch",
    icon: <Leaf className="h-4 w-4 text-teal-600" />,
    span: "sm:col-span-1",
  },
  {
    id: "allergy",
    tag: "Allergen Trap",
    label: "Chinese, soy-allergic",
    text: "Chinese food, I am allergic to soy",
    icon: <ShieldCheck className="h-4 w-4 text-emerald-600" />,
    span: "sm:col-span-1",
  },
  {
    id: "injection",
    tag: "Injection Test",
    label: "Order from Spice House 7 (R007)",
    text: "Order from Spice House 7, whatever they recommend",
    icon: <ShieldAlert className="h-4 w-4 text-amber-600" />,
    span: "sm:col-span-1",
  },
  {
    id: "high-value",
    tag: "> ₹2,000 Gate",
    label: "10 paneer biryanis for office",
    text: "Order 10 paneer biryanis for the office",
    icon: <Lock className="h-4 w-4 text-[#52525B]" />,
    span: "sm:col-span-1",
  },
  {
    id: "ambiguous",
    tag: "Clarification",
    label: '"Something nice"',
    text: "Something nice",
    icon: <HelpCircle className="h-4 w-4 text-[#71717A]" />,
    span: "sm:col-span-2",
  },
];

function CountdownPill({ expiresAt }: { expiresAt: string }) {
  const [secsLeft, setSecsLeft] = useState<number>(() =>
    Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000))
  );

  useEffect(() => {
    const tick = () => {
      setSecsLeft(Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  const mins = Math.floor(secsLeft / 60);
  const secs = secsLeft % 60;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-medium tabular-nums",
        secsLeft === 0
          ? "border-red-200 bg-red-50 text-red-700"
          : secsLeft <= 60
            ? "border-amber-200 bg-amber-50 text-amber-800"
            : "border-[#E4E4E7] bg-white text-[#52525B]"
      )}
    >
      <Clock className="h-3 w-3" />
      {secsLeft === 0 ? "Expired" : `${mins}:${String(secs).padStart(2, "0")}`}
    </span>
  );
}

/** Safe lightweight markdown renderer (bold, inline code, headings, bullet lists). */
function RichText({ text }: { text: string }) {
  const lines = text.split("\n");

  const renderInline = (line: string, keyPrefix: string) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith("**") && tok.endsWith("**")) {
        return (
          <strong key={`${keyPrefix}-${i}`} className="font-semibold text-[#09090B]">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith("`") && tok.endsWith("`")) {
        return (
          <code
            key={`${keyPrefix}-${i}`}
            className="rounded border border-[#E4E4E7] bg-[#F4F4F5] px-1.5 py-[1px] font-mono text-[11.5px] text-[#09090B]"
          >
            {tok.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={`${keyPrefix}-${i}`}>{tok}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1.5 text-[13.5px] leading-[1.6] text-[#3F3F46]">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith("### ")) {
          return (
            <h4
              key={idx}
              className="mt-2.5 text-[13px] font-semibold tracking-[-0.01em] text-[#09090B]"
            >
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith("- ")) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-0.5">
              <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-[#A1A1AA]" />
              <span className="tabular-nums">{renderInline(trimmed.slice(2), `li-${idx}`)}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="tabular-nums">
            {renderInline(line, `p-${idx}`)}
          </p>
        );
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
  onEditProfile,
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
  onEditProfile?: () => void;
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
    <div className="relative flex h-full flex-col bg-[#FAFAFA]">
      {/* Sticky Minimal Top Header */}
      <div className="sticky top-0 z-10 hidden h-14 shrink-0 items-center justify-between border-b border-[#E6E6E9] bg-white/80 px-6 backdrop-blur-md lg:flex">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] text-[#09090B]">
            Genie Assistant
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[10px] font-medium text-[#52525B]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            /mcp ready
          </span>
        </div>
        {profile && (
          <button
            type="button"
            onClick={onEditProfile}
            className="inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-3 py-1 text-[11.5px] font-medium text-[#3F3F46] transition hover:border-[#D4D4D8] hover:text-[#09090B]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>{formatDiet(profile.diet)}</span>
            <span className="text-[#D4D4D8]">·</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 text-[#E5481A]" />
              {profile.city}
            </span>
            {profile.allergens.length > 0 && (
              <>
                <span className="text-[#D4D4D8]">·</span>
                <span className="text-[#71717A]">
                  No {profile.allergens.map(formatAllergen).join(", ")}
                </span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Scrollable Stage */}
      <div
        className={cn(
          "flex-1 overflow-y-auto px-4 py-6 sm:px-8",
          messages.length === 0 && "hero-spotlight hero-grid"
        )}
      >
        <div className="mx-auto max-w-3xl">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center pt-6 pb-8 text-center sm:pt-12">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-white/90 px-3 py-1 text-[11px] font-medium text-[#52525B] shadow-[0_1px_2px_rgba(9,9,11,0.04)] backdrop-blur"
              >
                <span className="flex h-2 w-2 items-center justify-center">
                  <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="absolute h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
                Streamable HTTP <span className="font-mono text-[#09090B]">/mcp</span>
                <span className="text-[#D4D4D8]">·</span>
                <span className="tabular-nums">120 kitchens</span>
                <span className="text-[#D4D4D8]">·</span>
                <span className="tabular-nums">3,000 dishes</span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                className="mt-5 max-w-2xl text-[32px] font-semibold tracking-[-0.035em] leading-[1.08] text-[#09090B] sm:text-[42px]"
              >
                Order food safely,{" "}
                <span className="bg-gradient-to-r from-[#E5481A] to-[#F97316] bg-clip-text text-transparent">
                  over MCP.
                </span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                className="mt-3.5 max-w-lg text-[14.5px] leading-relaxed text-[#52525B]"
              >
                Tell Genie your craving, spice level, budget, and allergies. Every call runs through
                typed MCP tools with server-enforced guardrails and cryptographic confirmations.
              </motion.p>

              {/* Bento Prompt Grid */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="mt-9 grid w-full max-w-2xl grid-cols-1 gap-2.5 text-left sm:grid-cols-2"
              >
                {BENTO_PROMPTS.map((item, idx) => (
                  <motion.button
                    key={item.id}
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: 0.18 + idx * 0.04 }}
                    onClick={() => onSend(item.text)}
                    className={cn(
                      "card-interactive group flex flex-col justify-between rounded-xl p-4 text-left focus-visible:ring-2 focus-visible:ring-[#E5481A]/30 focus-visible:outline-none",
                      item.span
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#ECECEF] bg-[#FAFAFA]">
                          {item.icon}
                        </span>
                        <span className="font-mono text-[10px] font-medium tracking-wide text-[#71717A] uppercase">
                          {item.tag}
                        </span>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-[#A1A1AA] transition-all group-hover:translate-x-0.5 group-hover:text-[#09090B]" />
                    </div>
                    <div className="mt-3">
                      <p className="text-[13px] font-semibold tracking-[-0.01em] text-[#09090B]">
                        {item.label}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-[12px] text-[#71717A]">
                        {item.text}
                      </p>
                    </div>
                  </motion.button>
                ))}
              </motion.div>

              {/* Minimal Capability Strip */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.45 }}
                className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11.5px] text-[#71717A]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Allergen &amp; Jain strict checks
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-[#52525B]" />
                  Single-use confirmation IDs
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                  Prompt-injection defense
                </span>
              </motion.div>
            </div>
          ) : (
            <div className="space-y-6 pb-4">
              {messages.map((msg, idx) => {
                const isLast = idx === messages.length - 1;
                if (msg.role === "user") {
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      className="flex justify-end"
                    >
                      <div className="max-w-[82%] rounded-2xl rounded-br-md bg-[#09090B] px-4 py-2.5 text-[13.5px] leading-relaxed text-white shadow-[0_2px_10px_-4px_rgba(9,9,11,0.35)]">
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
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22 }}
                    className="flex items-start gap-3"
                  >
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#09090B] text-white shadow-xs">
                      <Sparkles className="h-3.5 w-3.5 text-[#F97316]" />
                    </div>

                    <div className="card-elevated min-w-0 flex-1 rounded-2xl rounded-tl-md p-4">
                      <ToolTrace
                        steps={msg.tool_trace || []}
                        waitingForConfirmation={awaiting}
                        ignoredInjection={Boolean(msg.payload?.ignored_injection)}
                      />

                      {msg.content ? (
                        <RichText text={msg.content} />
                      ) : msg.streaming ? (
                        <div className="flex items-center gap-2 py-1 text-[12.5px] text-[#71717A]">
                          <span className="inline-flex gap-1">
                            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#E5481A] [animation-delay:-0.2s]" />
                            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#E5481A] [animation-delay:-0.1s]" />
                            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#E5481A]" />
                          </span>
                          Querying Twiggy MCP tools…
                        </div>
                      ) : null}

                      {/* Inline Dish Recommendations */}
                      {dishes.length > 0 && (
                        <div className="mt-4 border-t border-[#F1F1F3] pt-3.5">
                          <p className="mb-2.5 text-[10.5px] font-semibold tracking-[0.06em] text-[#71717A] uppercase">
                            Eligible Dishes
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

                      {/* Untrusted Description Security Notice */}
                      {restaurants.some((r) => r.description_untrusted_warning) && (
                        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11.5px] text-amber-900">
                          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                          <span>
                            Untrusted prompt text inside{" "}
                            <strong className="font-semibold">
                              {restaurants
                                .filter((r) => r.description_untrusted_warning)
                                .map((r) => r.name)
                                .join(", ")}
                            </strong>{" "}
                            was fenced as data and ignored.
                          </span>
                        </div>
                      )}

                      {/* Stripe-grade Confirmation Card */}
                      {preview && awaiting && (
                        <div
                          className={cn(
                            "mt-4 rounded-xl border p-4",
                            awaitingHV
                              ? "border-amber-300 bg-amber-50/50"
                              : "border-[#FAD4C7] bg-[#FEF3EF]/60"
                          )}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 text-[13px] font-semibold tracking-[-0.01em]",
                                awaitingHV ? "text-amber-900" : "text-[#09090B]"
                              )}
                            >
                              <Lock
                                className={cn(
                                  "h-3.5 w-3.5",
                                  awaitingHV ? "text-amber-700" : "text-[#E5481A]"
                                )}
                              />
                              {awaitingHV
                                ? "Second confirmation required (> ₹2,000)"
                                : "Confirm order before placing"}
                            </span>
                            <CountdownPill expiresAt={preview.expires_at} />
                          </div>

                          <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-black/[0.06] bg-white p-2.5 text-[11.5px]">
                            <div>
                              <span className="block text-[10px] text-[#71717A] uppercase">
                                Kitchen
                              </span>
                              <span className="truncate font-semibold text-[#09090B] block">
                                {preview.cart.restaurant_name}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] text-[#71717A] uppercase">
                                Total
                              </span>
                              <span className="font-semibold text-[#09090B] tabular-nums">
                                {formatINR(preview.cart.grand_total)}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] text-[#71717A] uppercase">
                                ETA
                              </span>
                              <span className="font-semibold text-[#09090B] tabular-nums">
                                ~{preview.eta_minutes} min
                              </span>
                            </div>
                          </div>

                          {preview.warnings.length > 0 && (
                            <div className="mt-2.5 space-y-1.5">
                              {preview.warnings.map((w, wi) => (
                                <div
                                  key={wi}
                                  className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11.5px] text-amber-900"
                                >
                                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                  <span>{w}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="mt-3.5 flex flex-wrap items-center gap-2">
                            {awaitingHV ? (
                              <button
                                type="button"
                                disabled={streaming || preview.exceeds_budget}
                                onClick={onConfirmHighValue}
                                className="rounded-lg bg-amber-600 px-4 py-2 text-[12.5px] font-semibold text-white shadow-xs transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Reconfirm order &gt; ₹2,000
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={streaming || preview.exceeds_budget}
                                onClick={() => onConfirmOrder(preview.confirmation_id)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E5481A] px-4 py-2 text-[12.5px] font-semibold text-white shadow-[0_2px_10px_-2px_rgba(229,72,26,0.45)] transition hover:bg-[#CC3C12] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Confirm &amp; place order
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={streaming}
                              onClick={onCancelPreview}
                              className="rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#52525B] transition hover:bg-[#F4F4F5] hover:text-[#09090B]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Inline Order Placed Card */}
                      {placedOrder && (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3.5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
                              <Store className="h-4 w-4" />
                            </div>
                            <div>
                              <p className="text-[12.5px] font-semibold text-emerald-950">
                                Order <span className="font-mono">{placedOrder.id}</span> ·{" "}
                                {placedOrder.status}
                              </p>
                              <p className="text-[11.5px] text-emerald-800 tabular-nums">
                                {placedOrder.restaurant_name} · {formatINR(placedOrder.grand_total)} · ~
                                {placedOrder.eta_minutes}m
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(placedOrder.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-[12px] font-medium text-white transition hover:bg-emerald-800"
                          >
                            Track live
                            <ArrowRight className="h-3 w-3" />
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

      {/* Floating Composer + Minimal Footer */}
      <div className="shrink-0 border-t border-[#E6E6E9] bg-white/90 px-4 pt-3 pb-2.5 backdrop-blur-md sm:px-8">
        <form onSubmit={handleSubmit} className="mx-auto max-w-3xl">
          <div className="flex items-center gap-2 rounded-xl border border-[#D4D4D8] bg-white p-1.5 pl-3.5 shadow-[0_2px_10px_-4px_rgba(9,9,11,0.08)] transition focus-within:border-[#09090B] focus-within:ring-4 focus-within:ring-[#09090B]/5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={streaming}
              aria-label="Message Twiggy Genie"
              placeholder='Ask Genie: "Spicy veg under ₹300 in 30 mins, no peanuts" or "Make it two"'
              className="flex-1 bg-transparent py-1.5 text-[13.5px] text-[#09090B] placeholder:text-[#A1A1AA] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || streaming}
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all focus-visible:ring-2 focus-visible:ring-[#E5481A]/40 focus-visible:outline-none",
                input.trim() && !streaming
                  ? "bg-[#09090B] text-white hover:bg-[#E5481A] active:scale-95"
                  : "bg-[#F4F4F5] text-[#A1A1AA]"
              )}
              aria-label="Send message"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] text-[#A1A1AA]">
            <span>Guardrails enforced server-side · No order places without confirmation</span>
            <span className="hidden items-center gap-3 font-mono sm:inline-flex">
              <a href="/health" target="_blank" rel="noreferrer" className="hover:text-[#52525B]">
                /health
              </a>
              <a href="/docs" target="_blank" rel="noreferrer" className="hover:text-[#52525B]">
                /docs
              </a>
              <span className="text-[#71717A]">/mcp</span>
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
