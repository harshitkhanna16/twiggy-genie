"use client";

import React from "react";
import { motion } from "framer-motion";
import { Clock, Lock, Plus, Star } from "lucide-react";
import type { Dish } from "@/lib/types";
import { cn, formatAllergen, formatINR } from "@/lib/utils";
import { Badge, DietIcon, SpiceMeter } from "./ui/Badges";

export function DishCard({
  dish,
  onAdd,
  adding = false,
  compact = false,
}: {
  dish: Dish;
  onAdd?: (dish: Dish) => void;
  adding?: boolean;
  compact?: boolean;
}) {
  const blocked = dish.safe_for_user === false;

  return (
    <motion.div
      whileHover={blocked ? undefined : { y: -2 }}
      transition={{ duration: 0.16 }}
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-xl border backdrop-blur-md transition-all",
        compact ? "p-3" : "p-4",
        blocked
          ? "border-rose-400/25 bg-rose-950/20"
          : "border-white/[0.08] bg-white/[0.035] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-[#FF642E]/45 hover:bg-white/[0.055] hover:shadow-[0_14px_34px_-16px_rgba(255,100,46,0.35)]"
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-start gap-2">
            <div className="mt-0.5 shrink-0">
              <DietIcon vegType={dish.veg_type} />
            </div>
            <div className="min-w-0">
              <h4 className="truncate text-[13px] font-semibold tracking-[-0.01em] text-white">
                {dish.name}
              </h4>
              {dish.restaurant_name && (
                <p className="mt-0.5 truncate text-[11px] text-[#9E9690]">{dish.restaurant_name}</p>
              )}
            </div>
          </div>
          <span className="shrink-0 font-display text-[13.5px] font-bold text-[#FFB020] tabular-nums">
            {formatINR(dish.price)}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {dish.jain_friendly && <Badge variant="jain">Jain</Badge>}
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-200 tabular-nums">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            {dish.rating.toFixed(1)}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#9E9690] tabular-nums">
            <Clock className="h-3 w-3" />
            {dish.eta_minutes ? `${dish.eta_minutes}m` : `${dish.prep_minutes}m prep`}
          </span>
          <SpiceMeter level={dish.spice_level} />
        </div>

        {dish.allergens && dish.allergens.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {dish.allergens.map((alg) => (
              <span
                key={alg}
                className="rounded-md border border-white/[0.08] bg-white/[0.05] px-1.5 py-[1px] text-[10px] font-medium text-zinc-300"
              >
                {formatAllergen(alg)}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2.5 text-[10.5px] font-medium text-emerald-400/90">
            Zero listed allergens
          </p>
        )}

        {blocked && dish.safety_reasons && dish.safety_reasons.length > 0 && (
          <div className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-2 text-[11px] leading-snug text-rose-200">
            <Lock className="mt-0.5 h-3 w-3 shrink-0 text-rose-400" />
            <span>{dish.safety_reasons[0]}</span>
          </div>
        )}
      </div>

      {onAdd && (
        <div className="mt-3 flex items-center justify-between border-t border-white/[0.07] pt-2.5">
          <span className="font-mono text-[10px] text-zinc-500">{dish.id}</span>
          <button
            type="button"
            disabled={blocked || adding}
            onClick={() => onAdd(dish)}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-all focus-visible:ring-2 focus-visible:ring-[#FF642E]/40 focus-visible:outline-none",
              blocked
                ? "cursor-not-allowed bg-white/[0.05] text-zinc-500"
                : "border border-[#FF642E]/35 bg-[#FF642E]/15 text-[#FFB088] hover:border-[#FF642E] hover:bg-[#FF642E] hover:text-[#0B0706] active:scale-[0.97]"
            )}
          >
            {blocked ? (
              "Blocked"
            ) : (
              <>
                <Plus className="h-3 w-3" />
                {adding ? "Adding…" : "Add"}
              </>
            )}
          </button>
        </div>
      )}
    </motion.div>
  );
}
