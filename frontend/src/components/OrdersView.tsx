"use client";

import React, { useEffect } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, MapPin, Package, XCircle } from "lucide-react";
import { API_BASE, getStoredToken } from "@/lib/api";
import type { Order } from "@/lib/types";
import {
  cn,
  formatINR,
  formatOrderStatus,
  getStatusColor,
  ORDER_STEPS,
} from "@/lib/utils";
import { DietIcon } from "./ui/Badges";

export function OrdersView({
  orders,
  onOrderUpdated,
  onCancelOrder,
  cancellingId,
  highlightOrderId,
}: {
  orders: Order[];
  onOrderUpdated: (order: Order) => void;
  onCancelOrder: (orderId: string) => void;
  cancellingId: string | null;
  highlightOrderId?: string | null;
}) {
  useEffect(() => {
    const active = orders.filter(
      (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
    );
    if (!active.length) return;
    const token = getStoredToken();
    if (!token) return;

    const controllers: AbortController[] = [];
    for (const ord of active) {
      const ctrl = new AbortController();
      controllers.push(ctrl);
      (async () => {
        try {
          const resp = await fetch(`${API_BASE}/api/orders/${ord.id}/stream`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: ctrl.signal,
          });
          if (!resp.ok || !resp.body) return;
          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buf = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const blocks = buf.split("\n\n");
            buf = blocks.pop() || "";
            for (const b of blocks) {
              const line = b.split("\n").find((l) => l.startsWith("data:"));
              if (line) {
                const updated = JSON.parse(line.slice(5).trim()) as Order;
                onOrderUpdated(updated);
              }
            }
          }
        } catch {
          // Aborted on unmount / transition
        }
      })();
    }
    return () => {
      for (const c of controllers) c.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders.map((o) => `${o.id}:${o.status}`).join("|")]);

  const activeCount = orders.filter(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
  ).length;

  return (
    <div className="flex h-full flex-col bg-[#FAFAFA]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#E6E6E9] bg-white/85 px-6 py-4 backdrop-blur-md">
        <div>
          <h2 className="text-[18px] font-semibold tracking-[-0.025em] text-[#09090B]">
            Orders
          </h2>
          <p className="text-[12px] text-[#71717A]">
            Live lifecycle: PLACED → ACCEPTED → PREPARING → OUT FOR DELIVERY → DELIVERED
          </p>
        </div>
        {activeCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
            Live SSE tracking
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#E6E6E9] bg-white text-[#A1A1AA]">
              <Package className="h-5 w-5" />
            </div>
            <p className="text-[13.5px] font-semibold text-[#09090B]">No orders yet</p>
            <p className="mt-1 max-w-xs text-[12px] text-[#71717A]">
              Place an order through Genie Chat or Explore to track real-time delivery updates.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-4">
            {orders.map((order) => {
              const stepIdx = ORDER_STEPS.indexOf(
                order.status as (typeof ORDER_STEPS)[number]
              );
              const isCancelled = order.status === "CANCELLED";

              return (
                <motion.div
                  key={order.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    "card-elevated rounded-2xl p-5",
                    highlightOrderId === order.id && "ring-2 ring-[#E5481A]/25 border-[#FAD4C7]"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[13.5px] font-semibold text-[#09090B]">
                          {order.id}
                        </span>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
                            getStatusColor(order.status)
                          )}
                        >
                          {formatOrderStatus(order.status)}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] text-[#52525B] tabular-nums">
                        {order.restaurant_name} · {order.distance_km} km · ~{order.eta_minutes}m ETA
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-[15px] font-semibold text-[#09090B]">
                        {formatINR(order.grand_total)}
                      </p>
                      <p className="text-[11px] text-[#A1A1AA]">
                        {new Date(order.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Lifecycle Stepper */}
                  {!isCancelled ? (
                    <div className="mt-5 grid grid-cols-5 gap-1.5">
                      {ORDER_STEPS.map((st, idx) => {
                        const done = idx <= stepIdx;
                        const current = idx === stepIdx && order.status !== "DELIVERED";
                        return (
                          <div key={st} className="flex flex-col items-center">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECECEF]">
                              <motion.div
                                initial={false}
                                animate={{ width: done ? "100%" : "0%" }}
                                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                                className={cn(
                                  "h-full rounded-full",
                                  order.status === "DELIVERED" ? "bg-emerald-600" : "bg-[#E5481A]"
                                )}
                              />
                            </div>
                            <span
                              className={cn(
                                "mt-1.5 flex items-center gap-1 text-center text-[9.5px] font-medium leading-tight",
                                current
                                  ? "text-[#E5481A]"
                                  : done
                                    ? "text-[#09090B]"
                                    : "text-[#A1A1AA]"
                              )}
                            >
                              {current && (
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#E5481A]" />
                              )}
                              {done && !current && (
                                <CheckCircle2 className="hidden h-2.5 w-2.5 text-emerald-600 sm:inline" />
                              )}
                              {formatOrderStatus(st)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-200/80 bg-red-50/80 px-3 py-2 text-[12px] text-red-700">
                      <XCircle className="h-4 w-4 shrink-0" />
                      Order cancelled before kitchen preparation.
                    </div>
                  )}

                  {/* Items Snapshot */}
                  <div className="mt-4 divide-y divide-[#F1F1F3] rounded-xl border border-[#E6E6E9] bg-[#FAFAFA] px-3.5 py-0.5">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between py-2 text-[12px]"
                      >
                        <div className="flex items-center gap-2">
                          <DietIcon vegType={item.veg_type} />
                          <span className="font-medium text-[#09090B]">
                            {item.quantity}× {item.dish_name}
                          </span>
                        </div>
                        <span className="font-medium text-[#52525B] tabular-nums">
                          {formatINR(item.line_total)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Meta & Cancel */}
                  <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                    <div className="space-y-1 text-[11.5px] text-[#71717A]">
                      <p className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3 w-3 text-[#E5481A]" />
                        {String(order.delivery_address?.line1 || "")},{" "}
                        {String(order.delivery_address?.city || "")}
                      </p>
                      <p className="inline-flex items-center gap-1.5">
                        <Clock className="h-3 w-3" />
                        {order.history[order.history.length - 1]?.reason || order.status}
                      </p>
                    </div>

                    {order.can_cancel && (
                      <button
                        type="button"
                        disabled={cancellingId === order.id}
                        onClick={() => onCancelOrder(order.id)}
                        className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-[12px] font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        {cancellingId === order.id ? "Cancelling…" : "Cancel order"}
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
