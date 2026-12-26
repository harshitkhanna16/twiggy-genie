"use client";

import React, { useEffect, useState } from "react";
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

  const openMenu = async (rid: string) => {
    setMenuLoading(true);
    try {
      const m = await fetchRestaurantMenu(rid);
      setActiveMenu(m);
    } finally {
      setMenuLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-[#FAF8F5]">
      <div className="border-b border-[#E8E1D7] bg-white px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#1B1815]">
              Explore Twiggy Restaurants
            </h2>
            <p className="text-xs text-[#6F655C]">
              120 seeded restaurants · 3,000 dishes across 6 Indian cities
            </p>
          </div>
          <span className="rounded-full bg-[#F3EFE9] px-3 py-1 font-mono text-xs font-semibold text-[#5B524A]">
            {restaurants.length} shown
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#9B9085]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search restaurant name or cuisine…"
              className="w-full rounded-xl border border-[#E8E1D7] bg-[#FAF8F5] py-2 pr-3 pl-9 text-xs outline-none focus:border-[#FC5A2B] focus:bg-white"
            />
          </div>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="rounded-xl border border-[#E8E1D7] bg-[#FAF8F5] px-3 py-2 text-xs font-medium outline-none focus:border-[#FC5A2B]"
          >
            <option value="">All 6 cities</option>
            {SUPPORTED_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            className="rounded-xl border border-[#E8E1D7] bg-[#FAF8F5] px-3 py-2 text-xs font-medium outline-none focus:border-[#FC5A2B]"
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
              "rounded-xl border px-3 py-2 text-xs font-semibold transition",
              openOnly
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-[#E8E1D7] bg-[#FAF8F5] text-[#5B524A]"
            )}
          >
            Open only
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-36 animate-pulse rounded-2xl border border-[#E8E1D7] bg-white" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {restaurants.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => openMenu(r.id)}
                className="flex flex-col justify-between rounded-2xl border border-[#E8E1D7] bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-[#FC5A2B]/45 hover:shadow-[0_10px_28px_-14px_rgba(252,90,43,0.3)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] font-semibold text-[#8B8076]">
                        {r.id}
                      </span>
                      <h3 className="text-sm font-bold text-[#1B1815]">{r.name}</h3>
                    </div>
                    <Badge variant={r.is_open ? "safe" : "danger"}>
                      {r.is_open ? "Open" : "Closed"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs font-medium text-[#FC5A2B]">{r.cuisine}</p>
                  <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#6F655C]">
                    {r.description}
                  </p>
                  {r.description_untrusted_warning && (
                    <div className="mt-2 inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                      <ShieldAlert className="h-3 w-3" />
                      Untrusted prompt text flagged
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[#F0EAE2] pt-2.5 text-[11.5px] text-[#5B524A]">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                    {r.rating.toFixed(1)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {r.city}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    ~{r.eta_minutes}m
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Menu Slide-over Modal */}
      {(activeMenu || menuLoading) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-2xl flex-col bg-[#FAF8F5] shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#E8E1D7] bg-white px-6 py-4">
              {activeMenu ? (
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-extrabold text-[#1B1815]">
                      {activeMenu.restaurant.name}
                    </h3>
                    <Badge variant={activeMenu.restaurant.is_open ? "safe" : "danger"}>
                      {activeMenu.restaurant.is_open ? "Open" : "Closed"}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-[#6F655C]">
                    {activeMenu.restaurant.cuisine} · {activeMenu.restaurant.city} ·{" "}
                    {activeMenu.restaurant.open_hours} · {activeMenu.total_dishes} dishes
                  </p>
                  {activeMenu.restaurant.description_untrusted_warning && (
                    <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-900">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      Catalog description contains prompt-injection text. Displayed strictly as data.
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm font-semibold">Loading menu…</p>
              )}
              <button
                type="button"
                onClick={() => setActiveMenu(null)}
                className="rounded-xl p-1.5 text-[#6F655C] hover:bg-[#F3EFE9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {menuLoading || !activeMenu ? (
                <p className="text-xs text-[#6F655C]">Fetching full menu…</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {activeMenu.dishes.map((dish) => (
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
          </div>
        </div>
      )}
    </div>
  );
}
