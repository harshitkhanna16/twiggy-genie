"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  ChevronRight,
  MessageSquare,
  Plus,
  Receipt,
  ShieldCheck,
  Sparkles,
  Store,
  UserCog,
} from "lucide-react";
import type { ConversationSummary, UserProfile } from "@/lib/types";
import { cn, formatAllergen, formatDiet, formatINR } from "@/lib/utils";

export type AppView = "chat" | "explore" | "orders" | "profile";

export function Sidebar({
  activeView,
  onSelectView,
  onNewChat,
  conversations,
  activeConversationId,
  onSelectConversation,
  profile,
  activeOrderCount,
  llmMode,
}: {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onNewChat: () => void;
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  profile: UserProfile | null;
  activeOrderCount: number;
  llmMode: string;
}) {
  const navItems: Array<{ id: AppView; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: "chat", label: "Genie Studio", icon: <Sparkles className="h-4 w-4" /> },
    { id: "explore", label: "Explore 120", icon: <Store className="h-4 w-4" /> },
    {
      id: "orders",
      label: "Live Orders",
      icon: <Receipt className="h-4 w-4" />,
      badge: activeOrderCount > 0 ? activeOrderCount : undefined,
    },
    { id: "profile", label: "Safety & Rules", icon: <UserCog className="h-4 w-4" /> },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-r border-white/[0.08] bg-[#0D0B12]/80 backdrop-blur-2xl">
      {/* Brand Header */}
      <div className="px-4 pt-5 pb-3">
        <button
          type="button"
          onClick={onNewChat}
          className="group flex w-full items-center gap-3 rounded-xl p-1 text-left focus-visible:ring-2 focus-visible:ring-[#FF642E]/40 focus-visible:outline-none"
        >
          <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF5D2A] via-[#FF822E] to-[#FFB020] text-[#0D0807] shadow-[0_0_24px_-4px_rgba(255,100,46,0.75)] transition-transform group-hover:scale-105">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.3">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 4v1.5M5.5 14h13a1.5 1.5 0 001.2-2.4A7 7 0 004.3 11.6 1.5 1.5 0 005.5 14zm-1 3.5h15"
              />
              <circle cx="12" cy="5.5" r="1.2" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-[15px] font-bold tracking-[-0.02em] text-white">
                Twiggy Genie
              </span>
              <span className="rounded-md border border-[#FF642E]/40 bg-[#FF642E]/15 px-1.5 py-[1px] font-mono text-[9px] font-semibold text-[#FF9B71]">
                MCP
              </span>
            </div>
            <p className="truncate text-[10.5px] text-[#9E9690]">Midnight culinary AI</p>
          </div>
        </button>

        <button
          type="button"
          onClick={onNewChat}
          className="btn-ember mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-[12.5px] font-semibold focus-visible:ring-2 focus-visible:ring-[#FFB020] focus-visible:outline-none"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          New Order Chat
        </button>
      </div>

      {/* Nav Links */}
      <nav aria-label="Primary" className="mt-1 space-y-1 px-3">
        {navItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[12.5px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[#FF642E]/40 focus-visible:outline-none",
                active ? "text-white" : "text-[#A69E96] hover:bg-white/[0.04] hover:text-white"
              )}
            >
              {active && (
                <motion.span
                  layoutId="sidebarNeonPill"
                  transition={{ type: "spring", stiffness: 500, damping: 36 }}
                  className="absolute inset-0 rounded-xl border border-[#FF642E]/35 bg-gradient-to-r from-[#FF642E]/20 via-[#FF822E]/10 to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2.5">
                <span className={active ? "text-[#FF8243]" : "text-[#8A827B]"}>{item.icon}</span>
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span className="relative z-10 rounded-full bg-[#FF642E] px-1.5 py-[1px] font-mono text-[10px] font-bold text-[#0B0706] tabular-nums shadow-[0_0_12px_rgba(255,100,46,0.7)]">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* History */}
      <div className="mt-6 flex-1 overflow-y-auto px-3 pb-3">
        <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.09em] text-[#7D756F] uppercase">
          Recent Sessions
        </p>
        {conversations.length === 0 ? (
          <p className="px-3 py-1 text-[11.5px] text-[#6A635E]">No chats yet — fire a craving.</p>
        ) : (
          <div className="space-y-0.5">
            {conversations.map((conv) => {
              const isSelected = activeView === "chat" && activeConversationId === conv.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConversation(conv.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[12px] transition-colors",
                    isSelected
                      ? "bg-white/[0.08] font-medium text-white"
                      : "text-[#9E9690] hover:bg-white/[0.04] hover:text-zinc-200"
                  )}
                >
                  <MessageSquare className="h-3 w-3 shrink-0 opacity-55" />
                  <span className="line-clamp-1">{conv.title}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Glowing Guardrails Card */}
      <div className="border-t border-white/[0.08] p-3">
        <button
          type="button"
          onClick={() => onSelectView("profile")}
          className="group relative w-full overflow-hidden rounded-xl border border-emerald-400/25 bg-gradient-to-br from-emerald-950/55 via-[#131119] to-[#17131E] p-3.5 text-left transition hover:border-emerald-400/45"
        >
          <div className="pointer-events-none absolute -top-8 -right-8 h-20 w-20 rounded-full bg-emerald-500/15 blur-2xl" />
          <div className="relative flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.07em] text-emerald-300 uppercase">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              Guardrails Live
            </span>
            <span className="rounded border border-white/12 bg-white/[0.06] px-1.5 py-[1px] font-mono text-[9.5px] font-medium text-zinc-300">
              {llmMode}
            </span>
          </div>
          {profile ? (
            <div className="relative mt-2.5 space-y-1 text-[11.5px]">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-white">
                  {formatDiet(profile.diet)} · {profile.city}
                </p>
                <ChevronRight className="h-3.5 w-3.5 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-300" />
              </div>
              <p className="truncate text-[11px] text-[#A69E96]">
                Blocked:{" "}
                <span className="font-medium text-zinc-200">
                  {profile.allergens.length
                    ? profile.allergens.map(formatAllergen).join(", ")
                    : "None"}
                </span>
              </p>
              <p className="flex items-center gap-1 text-[11px] text-[#A69E96] tabular-nums">
                <ShieldCheck className="h-3 w-3 text-emerald-400" />
                {profile.budget ? `Cap ${formatINR(profile.budget)}` : "₹2k reconfirm active"}
              </p>
            </div>
          ) : (
            <div className="mt-2.5 space-y-1.5">
              <div className="h-3 w-3/4 animate-pulse rounded bg-white/10" />
              <div className="h-2.5 w-1/2 animate-pulse rounded bg-white/5" />
            </div>
          )}
        </button>
      </div>
    </aside>
  );
}
