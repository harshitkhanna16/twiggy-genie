"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function DietIcon({
  vegType,
  size = "sm",
}: {
  vegType: "veg" | "egg" | "nonveg";
  size?: "sm" | "md";
}) {
  const box = size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";
  const dot = size === "md" ? "h-2 w-2" : "h-1.5 w-1.5";
  const styles =
    vegType === "veg"
      ? {
          border: "border-emerald-400/90",
          dot: "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]",
          label: "Vegetarian",
        }
      : vegType === "egg"
        ? {
            border: "border-amber-400/90",
            dot: "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.85)]",
            label: "Contains Egg",
          }
        : {
            border: "border-rose-400/90",
            dot: "bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.85)]",
            label: "Non-Vegetarian",
          };

  return (
    <span
      title={styles.label}
      aria-label={styles.label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-[#121017]",
        box,
        styles.border
      )}
    >
      <span className={cn("rounded-full", dot, styles.dot)} />
    </span>
  );
}

export function SpiceMeter({ level }: { level: number }) {
  const clamped = Math.max(0, Math.min(5, level));
  return (
    <span
      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#9E9690]"
      title={`Spice level ${clamped}/5`}
      aria-label={`Spice level ${clamped} out of 5`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={cn(
            "inline-block h-2.5 w-[3px] rounded-full transition-colors",
            i <= clamped
              ? clamped >= 4
                ? "bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.6)]"
                : clamped >= 3
                  ? "bg-[#FF642E] shadow-[0_0_6px_rgba(255,100,46,0.55)]"
                  : "bg-amber-400"
              : "bg-white/12"
          )}
        />
      ))}
      <span className="ml-1 font-mono text-[10px] tabular-nums">{clamped}/5</span>
    </span>
  );
}

export function Badge({
  children,
  variant = "neutral",
  className,
}: {
  children: React.ReactNode;
  variant?: "neutral" | "brand" | "safe" | "danger" | "warn" | "jain";
  className?: string;
}) {
  const variants = {
    neutral: "bg-white/[0.06] text-zinc-200 border-white/12",
    brand: "bg-[#FF642E]/15 text-[#FF9B71] border-[#FF642E]/35",
    safe: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
    danger: "bg-rose-500/15 text-rose-300 border-rose-400/30",
    warn: "bg-amber-500/15 text-amber-300 border-amber-400/30",
    jain: "bg-teal-500/15 text-teal-300 border-teal-400/30",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium whitespace-nowrap backdrop-blur-md",
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
