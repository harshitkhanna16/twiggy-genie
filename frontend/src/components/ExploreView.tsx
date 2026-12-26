"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Clock, MapPin, Search, ShieldAlert, Star, X } from "lucide-react";
import { fetchRestaurantMenu, fetchRestaurants } from "@/lib/api";
import {
  SUPPORTED_CITIES,
  SUPPORTED_CUISINES,
  type Dish,
  type RestaurantMenu,
  type RestaurantSummary,
  type UserProfile,
} from "@/lib/types";
import { cn, getCuisineTheme } from "@/lib/utils";
import { DishCard } from "./DishCard";
import { Badge } from "./ui/Badges";

export function ExploreView({
  profile,
  onAddDish,
  addingDishId,
}: {
  profile: UserProfile | null;
  onAddDish: (dish: Dish) => void;
  addingDishId: string | null;
}) {
  const [city, setCity] = useState<string>(profile?.city || "");
  const [cuisine, setCuisine] = useState<string>("");
  const [openOnly, setOpenOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeMenu, setActiveMenu] = useState<RestaurantMenu | null>(null);
  const [menuLoading, setMenuLoading] = useState(false);
  const [safeOnlyInDrawer, setSafeOnlyInDrawer] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchRestaurants({
      city: city || undefined,
      cuisine: cuisine || undefined,
      open_only: openOnly,
      q: query || undefined,
    })
      .then((res) => {
        if (active) setRestaurants(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [city, cuisine, openOnly, query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openMenu = async (rid: string) => {
    setMenuLoading(true);
    setSafeOnlyInDrawer(false);
    try {
      const m = await fetchRestaurantMenu(rid);
      setActiveMenu(m);
    } finally {
      setMenuLoading(false);
    }
  };

  const drawerDishes = activeMenu
    ? safeOnlyInDrawer
      ? activeMenu.dishes.filter((d) => d.safe_for_user !== false)
      : activeMenu.dishes
    : [];

  return (
    <div className="flex h-full flex-col">
      {/* Frosted Header & Filter Bar */}
      <div className="shrink-0 border-b border-white/[0.08] bg-[#0D0B12]/70 px-6 py-4 backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[22px] font-bold tracking-[-0.025em] text-white">
              Explore <span className="text-ember-animated">Kitchens</span>
            </h2>
            <p className="text-[12px] text-[#9E9690]">
              120 curated kitchens · 3,000 dishes across 6 Indian cities
            </p>
          </div>
          <span className="rounded-full border border-[#FF642E]/30 bg-[#FF642E]/12 px-3 py-1 font-mono text-[11px] font-semibold text-[#FFB088] tabular-nums">
            {restaurants.length} live
          </span>
        </div>

        {/* Search + Dropdowns */}
        <div className="mt-4 flex flex-wrap gap-2">
          <div className="relative min-w-[210px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search kitchens, tandoor, biryani, dosa…"
              aria-label="Search restaurants"
              className="w-full rounded-xl border border-white/[0.1] bg-black/40 py-2 pr-3 pl-9 text-[12.5px] text-white placeholder:text-zinc-500 outline-none transition focus:border-[#FF642E]/60 focus:ring-2 focus:ring-[#FF642E]/15"
            />
          </div>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            aria-label="Filter by city"
            className="rounded-xl border border-white/[0.1] bg-[#15131C] px-3 py-2 text-[12.5px] font-medium text-zinc-200 outline-none transition focus:border-[#FF642E]/60"
          >
            <option value="">All cities</option>
            {SUPPORTED_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setOpenOnly((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[12.5px] font-medium transition",
              openOnly
                ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-300 shadow-[0_0_16px_-6px_rgba(52,211,153,0.6)]"
                : "border-white/[0.1] bg-[#15131C] text-zinc-300 hover:border-white/25"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                openOnly ? "animate-pulse bg-emerald-400" : "bg-zinc-600"
              )}
            />
            Open now
          </button>
        </div>

        {/* Vibrant Cuisine Pills */}
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCuisine("")}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1 text-[11px] font-medium transition",
              cuisine === ""
                ? "border-[#FF642E]/60 bg-[#FF642E] font-semibold text-[#0B0706]"
                : "border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]"
            )}
          >
            All cuisines
          </button>
          {SUPPORTED_CUISINES.map((c) => {
            const theme = getCuisineTheme(c);
            const active = cuisine === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setCuisine(active ? "" : c)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition",
                  active
                    ? "border-[#FF642E]/60 bg-[#FF642E] font-semibold text-[#0B0706] shadow-[0_0_16px_-4px_rgba(255,100,46,0.7)]"
                    : "border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:border-white/20 hover:bg-white/[0.08]"
                )}
              >
                <span>{theme.emoji}</span>
                <span>{c}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Culinary Art Cards Grid */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-56 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]"
              />
            ))}
          </div>
        ) : restaurants.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <p className="font-display text-[16px] font-semibold text-white">No kitchens match</p>
            <p className="mt-1 text-[12.5px] text-[#9E9690]">
              Clear a filter or explore another Indian city.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {restaurants.map((r, i) => {
              const theme = getCuisineTheme(r.cuisine);
              return (
                <motion.button
                  key={r.id}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(i * 0.02, 0.28) }}
                  whileHover={{ y: -3 }}
                  onClick={() => openMenu(r.id)}
                  className="glass-card group flex flex-col overflow-hidden rounded-2xl text-left focus-visible:ring-2 focus-visible:ring-[#FF642E]/45 focus-visible:outline-none"
                >
                  {/* Signature Moody Culinary Banner */}
                  <div
                    className={cn(
                      "relative flex h-28 w-full flex-col justify-between overflow-hidden bg-gradient-to-br p-3.5",
                      theme.banner
                    )}
                  >
                    <div
                      className={cn(
                        "pointer-events-none absolute -top-8 -right-6 h-28 w-28 rounded-full blur-2xl transition-transform duration-500 group-hover:scale-125",
                        theme.glow
                      )}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-2 -bottom-4 text-[68px] leading-none opacity-85 drop-shadow-[0_12px_20px_rgba(0,0,0,0.55)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                    >
                      {theme.emoji}
                    </span>

                    <div className="relative flex items-center justify-between">
                      <span className="rounded-md border border-white/15 bg-black/45 px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-200 backdrop-blur-md">
                        {r.id}
                      </span>
                      <Badge variant={r.is_open ? "safe" : "danger"}>
                        {r.is_open && (
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                        )}
                        {r.is_open ? "Open" : "Closed"}
                      </Badge>
                    </div>

                    <div className="relative flex items-end justify-between">
                      <span
                        className={cn(
                          "rounded-full border border-white/12 bg-black/45 px-2.5 py-0.5 text-[10.5px] font-semibold backdrop-blur-md",
                          theme.accent
                        )}
                      >
                        {r.cuisine}
                      </span>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate font-display text-[15px] font-bold tracking-[-0.015em] text-white group-hover:text-[#FFB088]">
                          {r.name}
                        </h3>
                        <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#FF8243]" />
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-[#9E9690]">
                        {r.description}
                      </p>
                      {r.description_untrusted_warning && (
                        <div className="mt-2 inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          <ShieldAlert className="h-3 w-3" />
                          Prompt injection isolated
                        </div>
                      )}
                    </div>

                    <div className="mt-3.5 flex items-center justify-between border-t border-white/[0.07] pt-3 text-[11.5px] tabular-nums">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-300">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {r.rating.toFixed(1)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#A69E96]">
                        <MapPin className="h-3 w-3" />
                        {r.city}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#A69E96]">
                        <Clock className="h-3 w-3 text-[#FF8243]" />~{r.eta_minutes}m
                      </span>
                      <span className="font-mono text-[10.5px] text-zinc-400">
                        {"₹".repeat(r.price_band || 2)}
                      </span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>

      {/* Smoked-Glass Menu Slide-over Drawer */}
      <AnimatePresence>
        {(activeMenu || menuLoading) && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveMenu(null)}
              className="absolute inset-0 bg-black/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 40 }}
              className="relative flex h-full w-full max-w-2xl flex-col border-l border-white/[0.1] bg-[#0F0D14]/95 shadow-2xl backdrop-blur-2xl"
            >
              <div
                className={cn(
                  "flex items-start justify-between border-b border-white/[0.08] bg-gradient-to-br px-6 py-5",
                  activeMenu ? getCuisineTheme(activeMenu.restaurant.cuisine).banner : "from-zinc-900 to-zinc-950"
                )}
              >
                {activeMenu ? (
                  <div className="min-w-0 pr-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xl">
                        {getCuisineTheme(activeMenu.restaurant.cuisine).emoji}
                      </span>
                      <h3 className="font-display text-[20px] font-bold tracking-[-0.02em] text-white">
                        {activeMenu.restaurant.name}
                      </h3>
                      <Badge variant={activeMenu.restaurant.is_open ? "safe" : "danger"}>
                        {activeMenu.restaurant.is_open ? "Open" : "Closed"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[12px] text-zinc-300 tabular-nums">
                      {activeMenu.restaurant.cuisine} · {activeMenu.restaurant.city} ·{" "}
                      {activeMenu.restaurant.open_hours} · {activeMenu.total_dishes} dishes
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSafeOnlyInDrawer((v) => !v)}
                        className={cn(
                          "rounded-lg border px-3 py-1 text-[11px] font-semibold transition",
                          safeOnlyInDrawer
                            ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                            : "border-white/15 bg-black/40 text-zinc-200 hover:bg-black/60"
                        )}
                      >
                        {safeOnlyInDrawer ? "✓ Safe dishes only" : "Show all (incl. blocked)"}
                      </button>
                      {activeMenu.restaurant.description_untrusted_warning && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                          Prompt injection neutralized (plain data only)
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-[13px] font-medium text-zinc-300">Loading menu…</p>
                )}
                <button
                  type="button"
                  onClick={() => setActiveMenu(null)}
                  aria-label="Close menu"
                  className="rounded-lg border border-white/10 bg-black/35 p-1.5 text-zinc-300 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                {menuLoading || !activeMenu ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="h-32 animate-pulse rounded-xl bg-white/[0.04]" />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {drawerDishes.map((dish) => (
                      <DishCard
                        key={dish.id}
                        dish={dish}
                        adding={addingDishId === dish.id}
                        onAdd={onAddDish}
                      />
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
