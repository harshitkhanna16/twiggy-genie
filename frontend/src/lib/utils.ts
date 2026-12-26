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
      return "bg-emerald-50 text-emerald-700 border-emerald-200/80";
    case "CANCELLED":
      return "bg-red-50 text-red-700 border-red-200/80";
    case "OUT_FOR_DELIVERY":
      return "bg-[#FEF3EF] text-[#CC3C12] border-[#FAD4C7]";
    case "PREPARING":
    case "ACCEPTED":
      return "bg-amber-50 text-amber-800 border-amber-200/80";
    default:
      return "bg-[#F4F4F5] text-[#3F3F46] border-[#E4E4E7]";
  }
}
