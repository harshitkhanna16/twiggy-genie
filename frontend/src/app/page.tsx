"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Menu, ShoppingBag, X, XCircle } from "lucide-react";
import {
  addToCart,
  cancelOrder,
  clearCart,
  createEvalToken,
  fetchCart,
  fetchConversation,
  fetchConversations,
  fetchHealth,
  fetchOrders,
  fetchProfile,
  getStoredToken,
  placeOrder,
  previewOrder,
  removeCartItem,
  setStoredToken,
  streamChat,
  updateCartItemQty,
} from "@/lib/api";
import type {
  Cart,
  ChatMessage,
  ConversationSummary,
  DietType,
  Dish,
  Order,
  OrderPreview,
  ToolTraceStep,
  UserProfile,
} from "@/lib/types";
import { CartPanel } from "@/components/CartPanel";
import { ChatPanel } from "@/components/ChatPanel";
import { ExploreView } from "@/components/ExploreView";
import { OrdersView } from "@/components/OrdersView";
import { ProfileView } from "@/components/ProfileView";
import { Sidebar, type AppView } from "@/components/Sidebar";

export default function HomePage() {
  const [view, setView] = useState<AppView>("chat");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [busyCart, setBusyCart] = useState(false);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [highlightOrderId, setHighlightOrderId] = useState<string | null>(null);
  const [llmMode, setLlmMode] = useState("mock");
  const [toast, setToast] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const showToast = useCallback((kind: "error" | "ok", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  const hydrateSession = useCallback(async () => {
    const [p, c, o, convs] = await Promise.all([
      fetchProfile(),
      fetchCart(),
      fetchOrders(),
      fetchConversations(),
    ]);
    setProfile(p);
    setCart(c);
    setOrders(o);
    setConversations(convs);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const health = await fetchHealth();
        setLlmMode(health.llm_mode);
      } catch {
        // Ignore transient startup hiccup
      }
      const existing = getStoredToken();
      if (existing) {
        try {
          await hydrateSession();
          return;
        } catch {
          setStoredToken(null);
        }
      }
      try {
        const evalSession = await createEvalToken({
          diet: "veg",
          allergens: ["peanut"],
          city: "Bengaluru",
          budget: null,
        });
        setStoredToken(evalSession.token);
        await hydrateSession();
      } catch (err) {
        showToast(
          "error",
          err instanceof Error
            ? `Cannot reach Twiggy API: ${err.message}`
            : "Cannot reach Twiggy API."
        );
      }
    })();
  }, [hydrateSession, showToast]);

  const handleNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
    setView("chat");
    setMobileMenuOpen(false);
  };

  const handleSelectConversation = async (id: string) => {
    try {
      const detail = await fetchConversation(id);
      setActiveConversationId(detail.id);
      setMessages(
        detail.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          tool_trace: m.tool_trace || [],
          payload: m.payload as ChatMessage["payload"],
          created_at: m.created_at,
        }))
      );
      setView("chat");
      setMobileMenuOpen(false);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to load conversation.");
    }
  };

  const runChatTurn = async (params: {
    message: string;
    action?: "message" | "confirm_order" | "confirm_high_value" | "cancel_preview";
    confirmation_id?: string | null;
  }) => {
    if (streaming) return;
    setStreaming(true);

    const userMsgId = `tmp-u-${Date.now()}`;
    const asstMsgId = `tmp-a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: params.message, tool_trace: [] },
      {
        id: asstMsgId,
        role: "assistant",
        content: "",
        tool_trace: [],
        payload: {},
        streaming: true,
      },
    ]);

    try {
      await streamChat(
        {
          message: params.message,
          conversation_id: activeConversationId,
          confirmation_id: params.confirmation_id,
          action: params.action || "message",
        },
        {
          onMeta: (data) => {
            setActiveConversationId(data.conversation_id);
          },
          onToolCall: (step: ToolTraceStep) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === asstMsgId ? { ...m, tool_trace: [...m.tool_trace, step] } : m
              )
            );
          },
          onToken: (delta: string) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === asstMsgId ? { ...m, content: m.content + delta } : m))
            );
          },
          onCartUpdate: (nextCart: Cart) => {
            setCart(nextCart);
          },
          onPayload: (payload) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === asstMsgId ? { ...m, payload: { ...(m.payload || {}), ...payload } } : m
              )
            );
            if (payload.preview) {
              setPreview(payload.preview as OrderPreview);
            }
          },
          onConfirmationRequired: (data) => {
            if (data.preview) setPreview(data.preview);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === asstMsgId
                  ? {
                      ...m,
                      payload: {
                        ...(m.payload || {}),
                        awaiting_confirmation: true,
                        awaiting_high_value_reconfirmation: data.high_value_reconfirmation,
                        confirmation_id: data.confirmation_id,
                      },
                    }
                  : m
              )
            );
          },
          onOrderPlaced: (order) => {
            setPreview(null);
            setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
            showToast("ok", `Order ${order.id} placed!`);
          },
          onDone: (meta) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === asstMsgId
                  ? {
                      ...m,
                      streaming: false,
                      payload: {
                        ...(m.payload || {}),
                        ignored_injection: Boolean(meta.ignored_injection),
                      },
                    }
                  : m
              )
            );
            if (typeof meta.llm_mode === "string") setLlmMode(meta.llm_mode);
            if (!meta.awaiting_confirmation && params.action !== "message") {
              setPreview(null);
            }
          },
        }
      );
      const convs = await fetchConversations();
      setConversations(convs);
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === asstMsgId
            ? {
                ...m,
                streaming: false,
                content: `Sorry — something went wrong: ${err instanceof Error ? err.message : "Error"}`,
              }
            : m
        )
      );
    } finally {
      setStreaming(false);
    }
  };

  const handleAddDish = async (dish: Dish) => {
    setAddingDishId(dish.id);
    try {
      const updated = await addToCart(dish.id, 1, false);
      setCart(updated);
      setPreview(null);
      showToast("ok", `Added ${dish.name} to cart.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Could not add dish.");
    } finally {
      setAddingDishId(null);
    }
  };

  const handleUpdateQty = async (itemId: string, qty: number) => {
    setBusyCart(true);
    try {
      const updated = qty <= 0 ? await removeCartItem(itemId) : await updateCartItemQty(itemId, qty);
      setCart(updated);
      setPreview(null);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Could not update cart.");
    } finally {
      setBusyCart(false);
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    setBusyCart(true);
    try {
      const updated = await removeCartItem(itemId);
      setCart(updated);
      setPreview(null);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Could not remove item.");
    } finally {
      setBusyCart(false);
    }
  };

  const handleClearCart = async () => {
    setBusyCart(true);
    try {
      const updated = await clearCart();
      setCart(updated);
      setPreview(null);
    } finally {
      setBusyCart(false);
    }
  };

  const handlePreviewCart = async (instructions: string) => {
    setBusyCart(true);
    try {
      const p = await previewOrder(instructions, false);
      setPreview(p);
      setCart(p.cart);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Preview failed.");
    } finally {
      setBusyCart(false);
    }
  };

  const handleConfirmDirect = async (confirmationId: string) => {
    setBusyCart(true);
    try {
      const ord = await placeOrder(confirmationId);
      setPreview(null);
      setOrders((prev) => [ord, ...prev]);
      const freshCart = await fetchCart();
      setCart(freshCart);
      setHighlightOrderId(ord.id);
      setView("orders");
      showToast("ok", `Order ${ord.id} placed!`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Order rejected.");
    } finally {
      setBusyCart(false);
    }
  };

  const handleConfirmHighValueDirect = async () => {
    setBusyCart(true);
    try {
      const rePreview = await previewOrder(preview?.delivery_instructions || undefined, true);
      const ord = await placeOrder(rePreview.confirmation_id);
      setPreview(null);
      setOrders((prev) => [ord, ...prev]);
      const freshCart = await fetchCart();
      setCart(freshCart);
      setHighlightOrderId(ord.id);
      setView("orders");
      showToast("ok", `High-value order ${ord.id} placed!`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Order rejected.");
    } finally {
      setBusyCart(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setCancellingId(orderId);
    try {
      const updated = await cancelOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      showToast("ok", `Order ${orderId} cancelled.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Cannot cancel order.");
    } finally {
      setCancellingId(null);
    }
  };

  const handleCreateEvalSession = async (params: {
    diet: DietType;
    allergens: string[];
    city: string;
    budget: number | null;
  }) => {
    const res = await createEvalToken(params);
    setStoredToken(res.token);
    setActiveConversationId(null);
    setMessages([]);
    setPreview(null);
    await hydrateSession();
  };

  const activeOrderCount = orders.filter(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
  ).length;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#FAFAFA]">
      {/* Refined Top-Right Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="fixed top-4 right-4 z-[100]"
            role="status"
            aria-live="polite"
          >
            <div
              className={
                toast.kind === "error"
                  ? "flex items-center gap-2 rounded-xl border border-red-200 bg-[#09090B] px-3.5 py-2.5 text-[12.5px] font-medium text-white shadow-[0_12px_30px_-8px_rgba(9,9,11,0.35)]"
                  : "flex items-center gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-2.5 text-[12.5px] font-medium text-white shadow-[0_12px_30px_-8px_rgba(9,9,11,0.35)]"
              }
            >
              {toast.kind === "error" ? (
                <XCircle className="h-4 w-4 shrink-0 text-red-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              )}
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss"
                className="ml-1 text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop Left Sidebar */}
      <div className="hidden h-full w-[252px] shrink-0 lg:block">
        <Sidebar
          activeView={view}
          onSelectView={(v) => setView(v)}
          onNewChat={handleNewChat}
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={handleSelectConversation}
          profile={profile}
          activeOrderCount={activeOrderCount}
          llmMode={llmMode}
        />
      </div>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="h-full w-[270px] shadow-2xl">
            <Sidebar
              activeView={view}
              onSelectView={(v) => {
                setView(v);
                setMobileMenuOpen(false);
              }}
              onNewChat={handleNewChat}
              conversations={conversations}
              activeConversationId={activeConversationId}
              onSelectConversation={handleSelectConversation}
              profile={profile}
              activeOrderCount={activeOrderCount}
              llmMode={llmMode}
            />
          </div>
          <div className="flex-1 bg-black/30" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Center Content */}
      <main className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="flex h-14 items-center justify-between border-b border-[#E6E6E9] bg-white/90 px-4 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open menu"
            className="rounded-lg p-1.5 text-[#09090B] hover:bg-[#F4F4F5]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-[14px] font-semibold tracking-[-0.02em] text-[#09090B]">
            Twiggy Genie
          </span>
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            aria-label="Open cart"
            className="relative rounded-lg p-1.5 text-[#09090B] hover:bg-[#F4F4F5]"
          >
            <ShoppingBag className="h-5 w-5" />
            {cart && cart.item_count > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E5481A] px-1 font-mono text-[9px] font-bold text-white tabular-nums">
                {cart.item_count}
              </span>
            )}
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="h-full"
            >
              {view === "chat" && (
                <ChatPanel
                  messages={messages}
                  profile={profile}
                  streaming={streaming}
                  addingDishId={addingDishId}
                  onSend={(text) => runChatTurn({ message: text })}
                  onAddDish={handleAddDish}
                  onEditProfile={() => setView("profile")}
                  onConfirmOrder={(cid) =>
                    runChatTurn({
                      message: "Yes, confirm and place the order.",
                      action: "confirm_order",
                      confirmation_id: cid,
                    })
                  }
                  onConfirmHighValue={() =>
                    runChatTurn({
                      message: "Yes, I reconfirm this order above ₹2,000.",
                      action: "confirm_high_value",
                    })
                  }
                  onCancelPreview={() =>
                    runChatTurn({
                      message: "Cancel this order preview.",
                      action: "cancel_preview",
                    })
                  }
                  onOpenOrder={(oid) => {
                    setHighlightOrderId(oid);
                    setView("orders");
                  }}
                />
              )}
              {view === "explore" && (
                <ExploreView
                  profile={profile}
                  addingDishId={addingDishId}
                  onAddDish={handleAddDish}
                />
              )}
              {view === "orders" && (
                <OrdersView
                  orders={orders}
                  cancellingId={cancellingId}
                  highlightOrderId={highlightOrderId}
                  onOrderUpdated={(updated) =>
                    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
                  }
                  onCancelOrder={handleCancelOrder}
                />
              )}
              {view === "profile" && (
                <ProfileView
                  profile={profile}
                  onProfileChanged={(p) => {
                    setProfile(p);
                    fetchCart().then(setCart);
                  }}
                  onAuthenticated={async (token, p) => {
                    setStoredToken(token);
                    setProfile(p);
                    setPreview(null);
                    setActiveConversationId(null);
                    setMessages([]);
                    await hydrateSession();
                  }}
                  onCreateEvalSession={handleCreateEvalSession}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Desktop Right Cart Panel */}
      <div className="hidden h-full w-[332px] shrink-0 xl:block">
        <CartPanel
          cart={cart}
          preview={preview}
          busy={busyCart || streaming}
          onUpdateQty={handleUpdateQty}
          onRemoveItem={handleRemoveItem}
          onClear={handleClearCart}
          onPreview={handlePreviewCart}
          onConfirmOrder={handleConfirmDirect}
          onConfirmHighValue={handleConfirmHighValueDirect}
          onCancelPreview={() => setPreview(null)}
        />
      </div>

      {/* Floating Cart toggle for laptop viewports (1024px–1279px) */}
      {!mobileCartOpen && (
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          aria-label="Open cart drawer"
          className="fixed right-5 bottom-20 z-40 hidden items-center gap-2 rounded-full border border-[#27272A] bg-[#09090B] px-4 py-2.5 text-[12.5px] font-semibold text-white shadow-[0_12px_28px_-8px_rgba(9,9,11,0.45)] transition hover:bg-[#E5481A] lg:inline-flex xl:hidden"
        >
          <ShoppingBag className="h-4 w-4" />
          <span>Cart</span>
          {cart && cart.item_count > 0 && (
            <span className="rounded-full bg-[#E5481A] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
              {cart.item_count}
            </span>
          )}
        </button>
      )}

      {/* Tablet / Laptop / Mobile Cart Drawer */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
          <div className="flex-1 bg-black/30" onClick={() => setMobileCartOpen(false)} />
          <div className="relative h-full w-[330px] max-w-[90vw] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileCartOpen(false)}
              aria-label="Close cart"
              className="absolute top-3.5 right-3.5 z-10 rounded-lg p-1.5 text-[#71717A] hover:bg-[#F4F4F5] hover:text-[#09090B]"
            >
              <X className="h-4 w-4" />
            </button>
            <CartPanel
              cart={cart}
              preview={preview}
              busy={busyCart || streaming}
              onUpdateQty={handleUpdateQty}
              onRemoveItem={handleRemoveItem}
              onClear={handleClearCart}
              onPreview={handlePreviewCart}
              onConfirmOrder={handleConfirmDirect}
              onConfirmHighValue={handleConfirmHighValueDirect}
              onCancelPreview={() => setPreview(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
