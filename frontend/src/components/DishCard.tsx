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
      whileHover={blocked ? undefined : { y: -1 }}
      transition={{ duration: 0.15 }}
      className={cn(
        "group relative flex flex-col justify-between rounded-xl border bg-white transition-all",
        compact ? "p-3" : "p-4",
        blocked
          ? "border-red-200/70 bg-red-50/25"
          : "border-[#E6E6E9] hover:border-[#D4D4D8] hover:shadow-[0_6px_20px_-10px_rgba(9,9,11,0.12)]"
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-start gap-2">
            <div className="mt-0.5 shrink-0">
              <DietIcon vegType={dish.veg_type} />
            </div>
            <div className="min-w-0">
              <h4 className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[#09090B]">
                {dish.name}
              </h4>
              {dish.restaurant_name && (
                <p className="mt-0.5 truncate text-[11px] text-[#71717A]">
                  {dish.restaurant_name}
                </p>
              )}
            </div>
          </div>
          <span className="shrink-0 text-[13px] font-semibold tracking-[-0.01em] text-[#09090B] tabular-nums">
            {formatINR(dish.price)}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {dish.jain_friendly && <Badge variant="jain">Jain</Badge>}
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3F3F46] tabular-nums">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            {dish.rating.toFixed(1)}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#71717A] tabular-nums">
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
                className="rounded-md border border-[#ECECEF] bg-[#F4F4F5] px-1.5 py-[1px] text-[10px] font-medium text-[#52525B]"
              >
                {formatAllergen(alg)}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2.5 text-[10.5px] font-medium text-emerald-700/90">
            No listed allergens
          </p>
        )}

        {blocked && dish.safety_reasons && dish.safety_reasons.length > 0 && (
          <div className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-red-200/80 bg-red-50/80 px-2.5 py-2 text-[11px] leading-snug text-red-700">
            <Lock className="mt-0.5 h-3 w-3 shrink-0" />
            <span>{dish.safety_reasons[0]}</span>
          </div>
        )}
      </div>

      {onAdd && (
        <div className="mt-3 flex items-center justify-between border-t border-[#F1F1F3] pt-2.5">
          <span className="font-mono text-[10px] text-[#A1A1AA]">{dish.id}</span>
          <button
            type="button"
            disabled={blocked || adding}
            onClick={() => onAdd(dish)}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-all focus-visible:ring-2 focus-visible:ring-[#E5481A]/35 focus-visible:outline-none",
              blocked
                ? "cursor-not-allowed bg-[#F4F4F5] text-[#A1A1AA]"
                : "border border-[#E4E4E7] bg-white text-[#09090B] hover:border-[#E5481A] hover:bg-[#E5481A] hover:text-white active:scale-[0.97]"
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
