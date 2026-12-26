"use client";

import React from "react";
import {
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
    { id: "explore", label: "Explore 120", icon: <Store className="h-4 w-4" /> },
    {
      id: "orders",
      label: "My Orders",
      icon: <Receipt className="h-4 w-4" />,
      badge: activeOrderCount > 0 ? activeOrderCount : undefined,
    },
    { id: "profile", label: "Profile & Rules", icon: <UserCog className="h-4 w-4" /> },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-r border-[#E8E1D7] bg-[#F6F2EC]">
      {/* Brand Header */}
      <div className="px-4 pt-5 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FC5A2B] to-[#FF8A4C] text-white shadow-[0_6px_14px_-4px_rgba(252,90,43,0.55)]">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2m-7 9h14a2 2 0 001.7-3A7 7 0 005.3 11 2 2 0 005 14zm-1 3h16m-11 3h6" />
              <circle cx="12" cy="5.5" r="1" fill="currentColor" />
            </svg>
          </div>
          <div>
            <h1 className="text-[15px] font-extrabold tracking-tight text-[#1B1815]">
              Twiggy <span className="text-[#FC5A2B]">Genie</span>
            </h1>
            <p className="text-[10px] font-medium text-[#6F655C]">Order over MCP</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onNewChat}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1B1815] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#312C27] active:scale-[0.98]"
        >
          <Plus className="h-3.5 w-3.5" />
          New Conversation
        </button>
      </div>

      {/* Primary Nav */}
      <nav className="space-y-1 px-3">
        {navItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={cn(
                "flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition",
                active
                  ? "bg-white text-[#FC5A2B] shadow-[0_1px_4px_rgba(27,24,21,0.06)]"
                  : "text-[#5B524A] hover:bg-white/60 hover:text-[#1B1815]"
              )}
            >
              <span className="inline-flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span className="rounded-full bg-[#FC5A2B] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Chat History */}
      <div className="mt-5 flex-1 overflow-y-auto px-3 pb-3">
        <p className="mb-2 px-2 text-[10px] font-bold tracking-wider text-[#8B8076] uppercase">
          Recent Chats
        </p>
        {conversations.length === 0 ? (
          <p className="px-2 text-[11px] text-[#8B8076]">No saved chats yet.</p>
        ) : (
          <div className="space-y-1">
            {conversations.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelectConversation(conv.id)}
                className={cn(
                  "flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-[11.5px] transition",
                  activeView === "chat" && activeConversationId === conv.id
                    ? "bg-white font-semibold text-[#1B1815] shadow-xs"
                    : "text-[#6F655C] hover:bg-white/60"
                )}
              >
                <MessageSquare className="mt-0.5 h-3 w-3 shrink-0 opacity-60" />
                <span className="line-clamp-1">{conv.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Active Safety Guardrail Footer */}
      <div className="border-t border-[#E8E1D7] p-3">
        <div className="rounded-xl border border-[#E5DDD2] bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wide text-emerald-700 uppercase">
              <ShieldCheck className="h-3.5 w-3.5" />
              Active Guardrails
            </span>
            <span className="rounded-md bg-[#F3EFE9] px-1.5 py-0.5 font-mono text-[9.5px] text-[#6F655C]">
              {llmMode}
            </span>
          </div>
          {profile ? (
            <div className="mt-2 space-y-1 text-[11px]">
              <p className="font-semibold text-[#1B1815]">
                {formatDiet(profile.diet)} · {profile.city}
              </p>
              <p className="text-[#6F655C]">
                Allergens:{" "}
                <span className="font-medium text-[#1B1815]">
                  {profile.allergens.length
                    ? profile.allergens.map(formatAllergen).join(", ")
                    : "None"}
                </span>
              </p>
              <p className="text-[#6F655C]">
                Budget:{" "}
                <span className="font-medium text-[#1B1815]">
                  {profile.budget ? formatINR(profile.budget) : "No cap (₹2k reconfirm)"}
                </span>
              </p>
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-[#6F655C]">Setting up session…</p>
          )}
        </div>
      </div>
    </aside>
  );
}
