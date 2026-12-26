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
      ? { border: "border-emerald-700/85", dot: "bg-emerald-700", label: "Vegetarian" }
      : vegType === "egg"
        ? { border: "border-amber-600/85", dot: "bg-amber-600", label: "Contains Egg" }
        : { border: "border-red-600/85", dot: "bg-red-600", label: "Non-Vegetarian" };

  return (
    <span
      title={styles.label}
      aria-label={styles.label}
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
    <span
      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#71717A]"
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
                ? "bg-[#DC2626]"
                : clamped >= 3
                  ? "bg-[#E5481A]"
                  : "bg-[#F59E0B]"
              : "bg-[#E4E4E7]"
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
    neutral: "bg-[#F4F4F5] text-[#3F3F46] border-[#E4E4E7]",
    brand: "bg-[#FEF3EF] text-[#CC3C12] border-[#FAD4C7]",
    safe: "bg-emerald-50/90 text-emerald-700 border-emerald-200/80",
    danger: "bg-red-50/90 text-red-700 border-red-200/80",
    warn: "bg-amber-50/90 text-amber-800 border-amber-200/80",
    jain: "bg-teal-50/90 text-teal-700 border-teal-200/80",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium tracking-[-0.005em] whitespace-nowrap",
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
