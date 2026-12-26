import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatAllergen(tag: string): string {
  return tag.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatDiet(diet: string): string {
  switch (diet) {
    case "veg":
      return "Vegetarian";
    case "jain":
      return "Jain";
    case "eggetarian":
      return "Eggetarian";
    case "nonveg":
      return "Non-Veg";
    default:
      return diet;
  }
}

export function formatOrderStatus(status: string): string {
  return status.replace(/_/g, " ");
}

export const ORDER_STEPS = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export function getStatusColor(status: string): string {
  switch (status) {
    case "DELIVERED":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-400/30";
    case "CANCELLED":
      return "bg-rose-500/15 text-rose-300 border-rose-400/30";
    case "OUT_FOR_DELIVERY":
      return "bg-[#FF642E]/15 text-[#FF9B71] border-[#FF642E]/35";
    case "PREPARING":
    case "ACCEPTED":
      return "bg-amber-500/15 text-amber-300 border-amber-400/30";
    default:
      return "bg-sky-500/15 text-sky-300 border-sky-400/30";
  }
}

export interface CuisineTheme {
  banner: string;
  accent: string;
  glow: string;
  emoji: string;
  tagline: string;
}

export function getCuisineTheme(cuisine: string): CuisineTheme {
  switch (cuisine) {
    case "South Indian":
      return {
        banner: "from-emerald-950/95 via-teal-900/70 to-[#1A1621]",
        accent: "text-emerald-300",
        glow: "bg-emerald-500/25",
        emoji: "🥞",
        tagline: "Crisp dosas & filter kaapi",
      };
    case "North Indian":
      return {
        banner: "from-orange-950/95 via-red-900/70 to-[#1A1621]",
        accent: "text-orange-300",
        glow: "bg-orange-500/25",
        emoji: "🍛",
        tagline: "Charcoal tandoor & rich gravies",
      };
    case "Biryani":
      return {
        banner: "from-amber-950/95 via-orange-900/70 to-[#1A1621]",
        accent: "text-amber-300",
        glow: "bg-amber-500/25",
        emoji: "🍚",
        tagline: "Saffron-kissed dum handis",
      };
    case "Chinese":
      return {
        banner: "from-rose-950/95 via-fuchsia-950/65 to-[#1A1621]",
        accent: "text-rose-300",
        glow: "bg-rose-500/25",
        emoji: "🥢",
        tagline: "Wok-tossed smoky heat",
      };
    case "Street Food":
      return {
        banner: "from-pink-950/90 via-orange-900/65 to-[#1A1621]",
        accent: "text-pink-300",
        glow: "bg-pink-500/25",
        emoji: "🌮",
        tagline: "Tangy midnight chaat bar",
      };
    case "Healthy":
      return {
        banner: "from-lime-950/90 via-emerald-900/65 to-[#1A1621]",
        accent: "text-lime-300",
        glow: "bg-lime-500/20",
        emoji: "🥗",
        tagline: "Fresh bowls & clean fuel",
      };
    case "Seafood":
      return {
        banner: "from-cyan-950/95 via-sky-900/65 to-[#1A1621]",
        accent: "text-cyan-300",
        glow: "bg-cyan-500/25",
        emoji: "🦐",
        tagline: "Coastal spice & lime",
      };
    case "Desserts":
      return {
        banner: "from-violet-950/95 via-fuchsia-950/70 to-[#1A1621]",
        accent: "text-violet-300",
        glow: "bg-violet-500/25",
        emoji: "🍨",
        tagline: "Velvet mithai & late sugar rush",
      };
    default:
      return {
        banner: "from-zinc-900 via-neutral-900 to-[#1A1621]",
        accent: "text-zinc-300",
        glow: "bg-zinc-500/20",
        emoji: "🍽️",
        tagline: "Curated kitchen",
      };
  }
}
