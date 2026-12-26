"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function DietIcon({ vegType, size = "sm" }: { vegType: "veg" | "egg" | "nonveg"; size?: "sm" | "md" }) {
  const box = size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";
  const dot = size === "md" ? "h-2 w-2" : "h-1.5 w-1.5";
  const styles =
    vegType === "veg"
      ? { border: "border-emerald-700", dot: "bg-emerald-700", label: "Vegetarian" }
      : vegType === "egg"
        ? { border: "border-amber-600", dot: "bg-amber-600", label: "Contains Egg" }
        : { border: "border-red-700", dot: "bg-red-700", label: "Non-Vegetarian" };

  return (
    <span
      title={styles.label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-white",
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
    <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#6F655C]" title={`Spice level ${clamped}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={cn(
            "inline-block h-1.5 w-1.5 rounded-full transition-colors",
            i <= clamped
              ? clamped >= 4
                ? "bg-red-500"
                : clamped >= 3
                  ? "bg-orange-500"
                  : "bg-amber-400"
              : "bg-[#E8E1D7]"
          )}
        />
      ))}
      <span className="ml-1 font-mono text-[10px]">{clamped}/5</span>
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
    neutral: "bg-[#F3EFE9] text-[#5B524A] border-[#E8E1D7]",
    brand: "bg-[#FFF0EA] text-[#D84315] border-[#FAD2C5]",
    safe: "bg-emerald-50 text-emerald-700 border-emerald-200",
    danger: "bg-red-50 text-red-700 border-red-200",
    warn: "bg-amber-50 text-amber-800 border-amber-200",
    jain: "bg-teal-50 text-teal-700 border-teal-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
