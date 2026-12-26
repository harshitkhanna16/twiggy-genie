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
    { id: "chat", label: "Genie Chat", icon: <Sparkles className="h-4 w-4" /> },
    { id: "explore", label: "Explore Kitchens", icon: <Store className="h-4 w-4" /> },
    {
      id: "orders",
      label: "Orders",
      icon: <Receipt className="h-4 w-4" />,
      badge: activeOrderCount > 0 ? activeOrderCount : undefined,
    },
    { id: "profile", label: "Safety & Profile", icon: <UserCog className="h-4 w-4" /> },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-r border-[#E6E6E9] bg-[#F7F7F8]">
      {/* Brand Mark */}
      <div className="px-4 pt-4 pb-3">
        <button
          type="button"
          onClick={onNewChat}
          className="group flex w-full items-center gap-2.5 rounded-lg p-1 text-left focus-visible:ring-2 focus-visible:ring-[#E5481A]/30 focus-visible:outline-none"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#09090B] text-white shadow-[0_2px_8px_rgba(9,9,11,0.18)] transition-transform group-hover:scale-[1.03]">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 4v1.5M5.5 14h13a1.5 1.5 0 001.2-2.4A7 7 0 004.3 11.6 1.5 1.5 0 005.5 14zm-1 3.5h15"
              />
              <circle cx="12" cy="5.5" r="1" fill="#E5481A" stroke="none" />
            </svg>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[13.5px] font-semibold tracking-[-0.02em] text-[#09090B]">
                Twiggy Genie
              </span>
              <span className="rounded bg-[#E5481A]/10 px-1 py-[1px] font-mono text-[9px] font-semibold text-[#E5481A]">
                MCP
              </span>
            </div>
            <p className="truncate text-[10.5px] text-[#71717A]">Safe AI Food Ordering</p>
          </div>
        </button>

        <button
          type="button"
          onClick={onNewChat}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[12px] font-medium text-[#09090B] shadow-[0_1px_2px_rgba(9,9,11,0.03)] transition hover:border-[#D4D4D8] hover:bg-[#FAFAFA] focus-visible:ring-2 focus-visible:ring-[#E5481A]/30 focus-visible:outline-none active:scale-[0.99]"
        >
          <Plus className="h-3.5 w-3.5 text-[#52525B]" />
          New chat
        </button>
      </div>

      {/* Primary Nav */}
      <nav aria-label="Primary" className="space-y-0.5 px-3">
        {navItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[12.5px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[#E5481A]/30 focus-visible:outline-none",
                active ? "text-[#09090B]" : "text-[#52525B] hover:bg-[#ECECEF]/70 hover:text-[#09090B]"
              )}
            >
              {active && (
                <motion.span
                  layoutId="sidebarActivePill"
                  transition={{ type: "spring", stiffness: 520, damping: 38 }}
                  className="absolute inset-0 rounded-lg border border-[#E4E4E7] bg-white shadow-[0_1px_2px_rgba(9,9,11,0.04)]"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2.5">
                <span className={active ? "text-[#E5481A]" : "text-[#71717A]"}>{item.icon}</span>
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span className="relative z-10 rounded-full bg-[#E5481A] px-1.5 py-[1px] font-mono text-[10px] font-semibold text-white tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Recent Conversations */}
      <div className="mt-5 flex-1 overflow-y-auto px-3 pb-3">
        <p className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-[0.06em] text-[#71717A] uppercase">
          History
        </p>
        {conversations.length === 0 ? (
          <p className="px-2.5 py-1 text-[11.5px] text-[#A1A1AA]">Your orders & chats appear here.</p>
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
                    "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors focus-visible:ring-2 focus-visible:ring-[#E5481A]/30 focus-visible:outline-none",
                    isSelected
                      ? "bg-[#ECECEF] font-medium text-[#09090B]"
                      : "text-[#52525B] hover:bg-[#ECECEF]/60 hover:text-[#09090B]"
                  )}
                >
                  <MessageSquare className="h-3 w-3 shrink-0 opacity-50" />
                  <span className="line-clamp-1">{conv.title}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Active Safety Guardrails Card */}
      <div className="border-t border-[#E6E6E9] p-3">
        <button
          type="button"
          onClick={() => onSelectView("profile")}
          className="group w-full rounded-xl border border-[#E4E4E7] bg-white p-3 text-left shadow-[0_1px_2px_rgba(9,9,11,0.03)] transition hover:border-[#D4D4D8] focus-visible:ring-2 focus-visible:ring-[#E5481A]/30 focus-visible:outline-none"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.05em] text-emerald-700 uppercase">
              <ShieldCheck className="h-3.5 w-3.5" />
              Guardrails On
            </span>
            <span className="rounded border border-[#ECECEF] bg-[#F4F4F5] px-1.5 py-[1px] font-mono text-[9.5px] font-medium text-[#52525B]">
              {llmMode}
            </span>
          </div>
          {profile ? (
            <div className="mt-2 space-y-1 text-[11.5px]">
              <div className="flex items-center justify-between">
                <p className="font-semibold tracking-[-0.01em] text-[#09090B]">
                  {formatDiet(profile.diet)} · {profile.city}
                </p>
                <ChevronRight className="h-3.5 w-3.5 text-[#A1A1AA] transition-transform group-hover:translate-x-0.5" />
              </div>
              <p className="truncate text-[11px] text-[#71717A]">
                Allergens:{" "}
                <span className="font-medium text-[#3F3F46]">
                  {profile.allergens.length
                    ? profile.allergens.map(formatAllergen).join(", ")
                    : "None"}
                </span>
              </p>
              <p className="text-[11px] text-[#71717A] tabular-nums">
                Budget:{" "}
                <span className="font-medium text-[#3F3F46]">
                  {profile.budget ? formatINR(profile.budget) : "No cap (₹2k reconfirm)"}
                </span>
              </p>
            </div>
          ) : (
            <div className="mt-2 space-y-1.5">
              <div className="h-3 w-3/4 animate-pulse rounded bg-[#ECECEF]" />
              <div className="h-2.5 w-1/2 animate-pulse rounded bg-[#F4F4F5]" />
            </div>
          )}
        </button>
      </div>
    </aside>
  );
}
