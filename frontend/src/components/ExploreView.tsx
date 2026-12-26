"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, MapPin, Search, ShieldAlert, Star, X } from "lucide-react";
import { fetchRestaurantMenu, fetchRestaurants } from "@/lib/api";
import {
  SUPPORTED_CITIES,
  SUPPORTED_CUISINES,
  type Dish,
  type RestaurantMenu,
  type RestaurantSummary,
  type UserProfile,
} from "@/lib/types";
import { cn } from "@/lib/utils";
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
    <div className="flex h-full flex-col bg-[#FAFAFA]">
      {/* Sticky Header + Filters */}
      <div className="shrink-0 border-b border-[#E6E6E9] bg-white/85 px-6 py-4 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-semibold tracking-[-0.025em] text-[#09090B]">
              Explore Kitchens
            </h2>
            <p className="text-[12px] text-[#71717A]">
              120 seeded restaurants · 3,000 dishes across 6 Indian cities
            </p>
          </div>
          <span className="rounded-full border border-[#E4E4E7] bg-[#FAFAFA] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#52525B] tabular-nums">
            {restaurants.length} kitchens
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#A1A1AA]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search restaurant or cuisine…"
              aria-label="Search restaurants"
              className="w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] py-2 pr-3 pl-9 text-[12.5px] text-[#09090B] placeholder:text-[#A1A1AA] outline-none transition focus:border-[#09090B] focus:bg-white"
            />
          </div>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            aria-label="Filter by city"
            className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[12.5px] font-medium text-[#3F3F46] outline-none transition focus:border-[#09090B]"
          >
            <option value="">All cities</option>
            {SUPPORTED_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            aria-label="Filter by cuisine"
            className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[12.5px] font-medium text-[#3F3F46] outline-none transition focus:border-[#09090B]"
          >
            <option value="">All cuisines</option>
            {SUPPORTED_CUISINES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setOpenOnly((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition",
              openOnly
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#D4D4D8]"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                openOnly ? "bg-emerald-600" : "bg-[#D4D4D8]"
              )}
            />
            Open only
          </button>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-36 animate-pulse rounded-xl border border-[#E6E6E9] bg-white"
              />
            ))}
          </div>
        ) : restaurants.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <p className="text-[13.5px] font-semibold text-[#09090B]">No matching kitchens</p>
            <p className="mt-1 text-[12px] text-[#71717A]">
              Try clearing your search or selecting another city.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {restaurants.map((r, i) => (
              <motion.button
                key={r.id}
                type="button"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(i * 0.015, 0.24) }}
                onClick={() => openMenu(r.id)}
                className="card-interactive flex flex-col justify-between rounded-xl p-4 text-left focus-visible:ring-2 focus-visible:ring-[#E5481A]/30 focus-visible:outline-none"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] text-[#A1A1AA]">{r.id}</span>
                      <h3 className="truncate text-[13.5px] font-semibold tracking-[-0.01em] text-[#09090B]">
                        {r.name}
                      </h3>
                    </div>
                    <Badge variant={r.is_open ? "safe" : "danger"}>
                      {r.is_open ? "Open" : "Closed"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11.5px] font-medium text-[#E5481A]">{r.cuisine}</p>
                  <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#71717A]">
                    {r.description}
                  </p>
                  {r.description_untrusted_warning && (
                    <div className="mt-2 inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                      <ShieldAlert className="h-3 w-3" />
                      Prompt text isolated
                    </div>
                  )}
                </div>

                <div className="mt-3.5 flex items-center justify-between border-t border-[#F1F1F3] pt-2.5 text-[11.5px] text-[#52525B] tabular-nums">
                  <span className="inline-flex items-center gap-1 font-medium text-[#09090B]">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    {r.rating.toFixed(1)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#71717A]">
                    <MapPin className="h-3 w-3" />
                    {r.city}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#71717A]">
                    <Clock className="h-3 w-3" />
                    ~{r.eta_minutes}m
                  </span>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </div>

      {/* Menu Slide-over Drawer */}
      <AnimatePresence>
        {(activeMenu || menuLoading) && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveMenu(null)}
              className="absolute inset-0 bg-[#09090B]/30 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 40 }}
              className="relative flex h-full w-full max-w-2xl flex-col border-l border-[#E6E6E9] bg-[#FAFAFA] shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-[#E6E6E9] bg-white px-6 py-4">
                {activeMenu ? (
                  <div className="min-w-0 pr-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#09090B]">
                        {activeMenu.restaurant.name}
                      </h3>
                      <Badge variant={activeMenu.restaurant.is_open ? "safe" : "danger"}>
                        {activeMenu.restaurant.is_open ? "Open" : "Closed"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[12px] text-[#71717A] tabular-nums">
                      {activeMenu.restaurant.cuisine} · {activeMenu.restaurant.city} ·{" "}
                      {activeMenu.restaurant.open_hours} · {activeMenu.total_dishes} dishes
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSafeOnlyInDrawer((v) => !v)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition",
                          safeOnlyInDrawer
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                            : "border-[#E4E4E7] bg-[#FAFAFA] text-[#52525B]"
                        )}
                      >
                        {safeOnlyInDrawer ? "Showing safe only" : "Show all (incl. blocked)"}
                      </button>
                      {activeMenu.restaurant.description_untrusted_warning && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                          Description contains prompt-injection text (rendered as plain data)
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-[13px] font-medium text-[#71717A]">Loading menu…</p>
                )}
                <button
                  type="button"
                  onClick={() => setActiveMenu(null)}
                  aria-label="Close menu"
                  className="rounded-lg p-1.5 text-[#71717A] transition hover:bg-[#F4F4F5] hover:text-[#09090B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                {menuLoading || !activeMenu ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="h-32 animate-pulse rounded-xl bg-white" />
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
