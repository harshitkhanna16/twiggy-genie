"use client";

import React, { useEffect } from "react";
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
  // Open live SSE / polling streams for active orders so status progresses automatically!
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
          // Aborted on unmount / order transition
        }
      })();
    }
    return () => {
      for (const c of controllers) c.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders.map((o) => `${o.id}:${o.status}`).join("|")]);

  return (
    <div className="flex h-full flex-col bg-[#FAF8F5]">
      <div className="border-b border-[#E8E1D7] bg-white px-6 py-5">
        <h2 className="text-xl font-extrabold tracking-tight text-[#1B1815]">
          My Orders &amp; Live Tracking
        </h2>
        <p className="text-xs text-[#6F655C]">
          Real-time SSE lifecycle: PLACED → ACCEPTED → PREPARING → OUT FOR DELIVERY → DELIVERED
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3EFE9] text-[#B8ADA2]">
              <Package className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-[#1B1815]">No orders yet</p>
            <p className="mt-1 max-w-xs text-xs text-[#6F655C]">
              Place an order through Twiggy Genie chat or Explore to watch live delivery updates.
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
                <div
                  key={order.id}
                  className={cn(
                    "rounded-2xl border bg-white p-5 shadow-xs transition",
                    highlightOrderId === order.id
                      ? "border-[#FC5A2B] ring-2 ring-[#FC5A2B]/15"
                      : "border-[#E8E1D7]"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#1B1815]">
                          {order.id}
                        </span>
                        <span
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold uppercase",
                            getStatusColor(order.status)
                          )}
                        >
                          {formatOrderStatus(order.status)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-[#5B524A]">
                        {order.restaurant_name} · {order.distance_km} km · ~{order.eta_minutes}m ETA
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-extrabold text-[#1B1815]">
                        {formatINR(order.grand_total)}
                      </p>
                      <p className="text-[10.5px] text-[#8B8076]">
                        {new Date(order.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Visual Lifecycle Stepper */}
                  {!isCancelled ? (
                    <div className="mt-5 grid grid-cols-5 gap-1.5">
                      {ORDER_STEPS.map((st, idx) => {
                        const done = idx <= stepIdx;
                        const current = idx === stepIdx;
                        return (
                          <div key={st} className="flex flex-col items-center">
                            <div
                              className={cn(
                                "h-1.5 w-full rounded-full transition-all",
                                done ? "bg-[#FC5A2B]" : "bg-[#EDE6DC]"
                              )}
                            />
                            <span
                              className={cn(
                                "mt-1.5 flex items-center gap-0.5 text-center text-[9.5px] font-semibold leading-tight",
                                current
                                  ? "text-[#FC5A2B]"
                                  : done
                                    ? "text-[#1B1815]"
                                    : "text-[#9B9085]"
                              )}
                            >
                              {done && <CheckCircle2 className="hidden h-2.5 w-2.5 sm:inline" />}
                              {formatOrderStatus(st)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      <XCircle className="h-4 w-4" />
                      This order was cancelled.
                    </div>
                  )}

                  {/* Items */}
                  <div className="mt-4 divide-y divide-[#F3EFE9] rounded-xl border border-[#F0EAE2] bg-[#FAF8F5] px-3 py-1">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between py-2 text-xs">
                        <div className="flex items-center gap-2">
                          <DietIcon vegType={item.veg_type} />
                          <span className="font-medium text-[#1B1815]">
                            {item.quantity}x {item.dish_name}
                          </span>
                        </div>
                        <span className="font-semibold text-[#5B524A]">
                          {formatINR(item.line_total)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Status History & Cancel */}
                  <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                    <div className="space-y-1 text-[11px] text-[#6F655C]">
                      <p className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-[#FC5A2B]" />
                        {String(order.delivery_address?.line1 || "")},{" "}
                        {String(order.delivery_address?.city || "")}
                      </p>
                      <p className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        Latest: {order.history[order.history.length - 1]?.reason || order.status}
                      </p>
                    </div>

                    {order.can_cancel && (
                      <button
                        type="button"
                        disabled={cancellingId === order.id}
                        onClick={() => onCancelOrder(order.id)}
                        className="rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        {cancellingId === order.id ? "Cancelling…" : "Cancel Order"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
