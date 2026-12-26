"use client";

import React, { useEffect } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, MapPin, Package, XCircle } from "lucide-react";
import { API_BASE, getStoredToken } from "@/lib/api";
import type { Order } from "@/lib/types";
import { cn, formatINR, formatOrderStatus, getStatusColor, ORDER_STEPS } from "@/lib/utils";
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
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0D0B12]/70 px-6 py-4 backdrop-blur-xl">
        <div>
          <h2 className="font-display text-[22px] font-bold tracking-[-0.025em] text-white">
            Live <span className="text-ember-animated">Orders</span>
          </h2>
          <p className="text-[12px] text-[#9E9690]">
            PLACED → ACCEPTED → PREPARING → OUT FOR DELIVERY → DELIVERED
          </p>
        </div>
        {activeCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            {activeCount} tracking live
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.09] bg-white/[0.03] text-[#FF8243]">
              <Package className="h-6 w-6" />
            </div>
            <p className="font-display text-[15px] font-semibold text-white">No orders yet</p>
            <p className="mt-1 max-w-xs text-[12px] text-[#9E9690]">
              Place an order in Genie Studio or Explore 120 to watch live SSE status updates.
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
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    "glass-panel rounded-2xl p-5",
                    highlightOrderId === order.id &&
                      "border-[#FF642E]/55 shadow-[0_0_36px_-12px_rgba(255,100,46,0.5)]"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[14px] font-semibold text-white">
                          {order.id}
                        </span>
                        <span
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
                            getStatusColor(order.status)
                          )}
                        >
                          {formatOrderStatus(order.status)}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] text-[#A69E96] tabular-nums">
                        {order.restaurant_name} · {order.distance_km} km · ~{order.eta_minutes}m ETA
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-display text-[17px] font-bold text-[#FFB020]">
                        {formatINR(order.grand_total)}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {new Date(order.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Glowing Progress Rail */}
                  {!isCancelled ? (
                    <div className="mt-5 grid grid-cols-5 gap-2">
                      {ORDER_STEPS.map((st, idx) => {
                        const done = idx <= stepIdx;
                        const current = idx === stepIdx && order.status !== "DELIVERED";
                        return (
                          <div key={st} className="flex flex-col items-center">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <motion.div
                                initial={false}
                                animate={{ width: done ? "100%" : "0%" }}
                                transition={{ duration: 0.45 }}
                                className={cn(
                                  "h-full rounded-full",
                                  order.status === "DELIVERED"
                                    ? "bg-gradient-to-r from-emerald-400 to-teal-300 shadow-[0_0_10px_#34d399]"
                                    : "bg-gradient-to-r from-[#FF5D2A] to-[#FFB020] shadow-[0_0_10px_rgba(255,100,46,0.8)]"
                                )}
                              />
                            </div>
                            <span
                              className={cn(
                                "mt-1.5 flex items-center gap-1 text-center text-[9.5px] font-medium leading-tight",
                                current
                                  ? "text-[#FFB088]"
                                  : done
                                    ? "text-white"
                                    : "text-zinc-600"
                              )}
                            >
                              {current && (
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF642E]" />
                              )}
                              {done && !current && (
                                <CheckCircle2 className="hidden h-2.5 w-2.5 text-emerald-400 sm:inline" />
                              )}
                              {formatOrderStatus(st)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">
                      <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      Order cancelled before kitchen preparation.
                    </div>
                  )}

                  <div className="mt-4 divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-black/30 px-3.5 py-0.5">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between py-2 text-[12px]"
                      >
                        <div className="flex items-center gap-2">
                          <DietIcon vegType={item.veg_type} />
                          <span className="font-medium text-white">
                            {item.quantity}× {item.dish_name}
                          </span>
                        </div>
                        <span className="font-medium text-[#FFB020] tabular-nums">
                          {formatINR(item.line_total)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                    <div className="space-y-1 text-[11.5px] text-[#A69E96]">
                      <p className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3 w-3 text-[#FF8243]" />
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
                        className="rounded-lg border border-rose-400/35 bg-rose-500/12 px-3 py-1.5 text-[12px] font-semibold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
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
