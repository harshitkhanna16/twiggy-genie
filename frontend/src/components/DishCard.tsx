"use client";

import React from "react";
import { Clock, Plus, ShieldBan, Star } from "lucide-react";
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
    <div
      className={cn(
        "group relative flex flex-col justify-between rounded-2xl border bg-white transition-all",
        compact ? "p-3" : "p-4",
        blocked
          ? "border-red-200/80 bg-red-50/30 opacity-85"
          : "border-[#E8E1D7] hover:border-[#FC5A2B]/40 hover:shadow-[0_6px_20px_-8px_rgba(252,90,43,0.18)]"
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <div className="mt-1">
              <DietIcon vegType={dish.veg_type} />
            </div>
            <div>
              <h4 className="text-sm font-semibold leading-snug text-[#1B1815]">
                {dish.name}
              </h4>
              {dish.restaurant_name && (
                <p className="mt-0.5 text-[11px] font-medium text-[#6F655C]">
                  {dish.restaurant_name}
                </p>
              )}
            </div>
          </div>
          <span className="shrink-0 text-sm font-bold text-[#1B1815]">
            {formatINR(dish.price)}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {dish.jain_friendly && <Badge variant="jain">Jain</Badge>}
          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700">
            <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
            {dish.rating.toFixed(1)}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#6F655C]">
            <Clock className="h-3 w-3" />
            {dish.eta_minutes ? `${dish.eta_minutes}m` : `${dish.prep_minutes}m prep`}
          </span>
          <SpiceMeter level={dish.spice_level} />
        </div>

        {dish.allergens && dish.allergens.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {dish.allergens.map((alg) => (
              <span
                key={alg}
                className="rounded-md bg-[#F3EFE9] px-1.5 py-0.5 text-[10px] font-medium text-[#6F655C]"
              >
                {formatAllergen(alg)}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-[10px] font-medium text-emerald-700/80">
            No listed allergens
          </p>
        )}

        {blocked && dish.safety_reasons && dish.safety_reasons.length > 0 && (
          <div className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 p-2 text-[11px] text-red-700">
            <ShieldBan className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{dish.safety_reasons[0]}</span>
          </div>
        )}
      </div>

      {onAdd && (
        <div className="mt-3 flex items-center justify-between border-t border-[#F0EAE2] pt-2.5">
          <span className="font-mono text-[10px] text-[#8B8076]">{dish.id}</span>
          <button
            type="button"
            disabled={blocked || adding}
            onClick={() => onAdd(dish)}
            className={cn(
              "inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all",
              blocked
                ? "cursor-not-allowed bg-[#EDE8E1] text-[#9A9087]"
                : "bg-[#FFF0EA] text-[#D84315] hover:bg-[#FC5A2B] hover:text-white active:scale-[0.98]"
            )}
          >
            {blocked ? (
              "Blocked"
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                {adding ? "Adding…" : "Add"}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
