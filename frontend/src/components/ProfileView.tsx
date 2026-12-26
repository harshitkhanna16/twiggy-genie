"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, KeyRound, MapPin, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { addAddress, deleteAddress, loginUser, signupUser, updateProfile } from "@/lib/api";
import {
  SUPPORTED_ALLERGENS,
  SUPPORTED_CITIES,
  type DietType,
  type UserProfile,
} from "@/lib/types";
import { cn, formatAllergen, formatDiet } from "@/lib/utils";

const DIET_OPTIONS: DietType[] = ["veg", "jain", "eggetarian", "nonveg"];

export function ProfileView({
  profile,
  onProfileChanged,
  onAuthenticated,
  onCreateEvalSession,
}: {
  profile: UserProfile | null;
  onProfileChanged: (p: UserProfile) => void;
  onAuthenticated: (token: string, p: UserProfile) => void;
  onCreateEvalSession: (params: {
    diet: DietType;
    allergens: string[];
    city: string;
    budget: number | null;
  }) => Promise<void>;
}) {
  const [diet, setDiet] = useState<DietType>(profile?.diet || "veg");
  const [city, setCity] = useState(profile?.city || "Bengaluru");
  const [allergens, setAllergens] = useState<string[]>(profile?.allergens || []);
  const [budget, setBudget] = useState<string>(profile?.budget ? String(profile.budget) : "");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedMcp, setCopiedMcp] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDiet(profile.diet);
    setCity(profile.city);
    setAllergens(profile.allergens || []);
    setBudget(profile.budget ? String(profile.budget) : "");
  }, [profile]);

  const [addrLine, setAddrLine] = useState("");
  const [addrArea, setAddrArea] = useState("");
  const [addrPin, setAddrPin] = useState("560038");

  const [authTab, setAuthTab] = useState<"eval" | "login" | "signup">("eval");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const updated = await updateProfile({
        diet,
        city,
        allergens,
        budget: budget ? Number(budget) : undefined,
        clear_budget: !budget,
      });
      onProfileChanged(updated);
      setSavedMsg("Safety guardrails synced across chat, bag, and /mcp.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addrLine.trim()) return;
    setErrorMsg(null);
    try {
      await addAddress({
        label: "Saved",
        line1: addrLine.trim(),
        area: addrArea.trim() || "Central",
        city,
        pincode: addrPin || "560001",
        is_default: true,
      });
      const refreshed = await updateProfile({});
      onProfileChanged(refreshed);
      setAddrLine("");
      setAddrArea("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not add address.");
    }
  };

  const handleDeleteAddr = async (id: string) => {
    try {
      await deleteAddress(id);
      const refreshed = await updateProfile({});
      onProfileChanged(refreshed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not delete address.");
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (authTab === "eval") {
        await onCreateEvalSession({
          diet,
          allergens,
          city,
          budget: budget ? Number(budget) : null,
        });
        setSavedMsg("Fresh isolated session created via POST /api/eval/token.");
      } else if (authTab === "login") {
        const res = await loginUser({ email, password });
        onAuthenticated(res.token, res.profile);
        setSavedMsg("Signed in.");
      } else {
        const res = await signupUser({
          email,
          password,
          full_name: fullName || "Twiggy User",
          diet,
          allergens,
          city,
          budget: budget ? Number(budget) : null,
        });
        onAuthenticated(res.token, res.profile);
        setSavedMsg("Account created and signed in.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    }
  };

  const copyMcpUrl = () => {
    const url = typeof window !== "undefined" ? `${window.location.origin}/mcp` : "/mcp";
    navigator.clipboard?.writeText(url);
    setCopiedMcp(true);
    window.setTimeout(() => setCopiedMcp(false), 1800);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-white/[0.08] bg-[#0D0B12]/70 px-6 py-4 backdrop-blur-xl">
        <h2 className="font-display text-[22px] font-bold tracking-[-0.025em] text-white">
          Safety &amp; <span className="text-ember-animated">Rules</span>
        </h2>
        <p className="text-[12px] text-[#9E9690]">
          Backend-enforced guardrails shared by Genie Studio and external MCP clients
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {savedMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-[12.5px] font-medium text-emerald-200">
              <Check className="h-4 w-4 shrink-0 text-emerald-400" />
              {savedMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-[12.5px] font-medium text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Guardrails Form */}
          <form onSubmit={handleSaveProfile} className="glass-panel rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#FF8243]" />
              <h3 className="font-display text-[15px] font-bold text-white">
                Dietary &amp; Allergen Armor
              </h3>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[11.5px] font-medium text-[#A69E96]">
                  Diet classification
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {DIET_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDiet(d)}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-[12px] font-semibold transition",
                        diet === d
                          ? "border-[#FF642E]/60 bg-[#FF642E]/20 text-white shadow-[0_0_16px_-6px_rgba(255,100,46,0.65)]"
                          : "border-white/[0.08] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07]"
                      )}
                    >
                      {formatDiet(d)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="profile-city"
                    className="mb-1 block text-[11.5px] font-medium text-[#A69E96]"
                  >
                    City
                  </label>
                  <select
                    id="profile-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#15131C] px-3 py-2 text-[12.5px] font-medium text-white outline-none focus:border-[#FF642E]/60"
                  >
                    {SUPPORTED_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="profile-budget"
                    className="mb-1 block text-[11.5px] font-medium text-[#A69E96]"
                  >
                    Default budget cap (₹, optional)
                  </label>
                  <input
                    id="profile-budget"
                    type="number"
                    min={50}
                    max={100000}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="e.g. 500 (blank = no cap)"
                    className="w-full rounded-xl border border-white/[0.1] bg-black/40 px-3 py-2 text-[12.5px] text-white placeholder:text-zinc-600 outline-none focus:border-[#FF642E]/60 tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-2 block text-[11.5px] font-medium text-[#A69E96]">
                Blocked allergens (enforced server-side on every query &amp; checkout)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SUPPORTED_ALLERGENS.map((alg) => {
                  const selected = allergens.includes(alg);
                  return (
                    <button
                      key={alg}
                      type="button"
                      onClick={() => toggleAllergen(alg)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-[11.5px] font-medium transition",
                        selected
                          ? "border-rose-400/50 bg-rose-500/20 text-rose-200 shadow-[0_0_14px_-4px_rgba(251,113,133,0.6)]"
                          : "border-white/[0.09] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]"
                      )}
                    >
                      {selected ? "✕ " : "+ "}
                      {formatAllergen(alg)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex justify-end border-t border-white/[0.07] pt-4">
              <button
                type="submit"
                disabled={saving}
                className="btn-ember rounded-xl px-5 py-2 text-[12.5px] font-bold disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save guardrails"}
              </button>
            </div>
          </form>

          {/* Bento row: Addresses + MCP Connect */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            <div className="glass-panel rounded-2xl p-5 lg:col-span-3">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#FF8243]" />
                <h3 className="font-display text-[15px] font-bold text-white">Delivery addresses</h3>
              </div>
              <div className="mt-3 space-y-2">
                {(profile?.addresses || []).map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-black/30 px-3.5 py-2.5 text-[12px]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white">
                        {a.label} · {a.city}{" "}
                        {a.is_default && (
                          <span className="ml-1 rounded bg-emerald-500/20 px-1.5 py-[1px] text-[9.5px] font-semibold text-emerald-300">
                            Default
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-[#9E9690]">
                        {a.line1}, {a.pincode}
                      </p>
                    </div>
                    {(profile?.addresses.length || 0) > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAddr(a.id)}
                        aria-label="Delete address"
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddAddress} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={addrLine}
                  onChange={(e) => setAddrLine(e.target.value)}
                  placeholder="Street, flat, landmark"
                  className="min-w-0 flex-1 rounded-xl border border-white/[0.1] bg-black/40 px-3 py-2 text-[12px] text-white placeholder:text-zinc-600 outline-none focus:border-[#FF642E]/60"
                />
                <input
                  type="text"
                  value={addrPin}
                  onChange={(e) => setAddrPin(e.target.value)}
                  placeholder="PIN"
                  className="w-20 rounded-xl border border-white/[0.1] bg-black/40 px-2.5 py-2 text-[12px] text-white outline-none focus:border-[#FF642E]/60 tabular-nums"
                />
                <button
                  type="submit"
                  aria-label="Add address"
                  className="btn-ember inline-flex shrink-0 items-center justify-center rounded-xl px-3"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" />
                </button>
              </form>
            </div>

            <div className="glass-panel flex flex-col justify-between rounded-2xl border-violet-400/20 bg-gradient-to-br from-violet-950/35 via-[#121017]/80 to-[#121017]/80 p-5 lg:col-span-2">
              <div>
                <h3 className="font-display text-[15px] font-bold text-white">Connect MCP</h3>
                <p className="mt-1 text-[12px] leading-relaxed text-[#A69E96]">
                  Drop into Claude Desktop, Cursor, or MCP Inspector with a Bearer token from{" "}
                  <code className="font-mono text-[#FFB088]">/api/eval/token</code>.
                </p>
                <div className="mt-3 rounded-xl border border-white/12 bg-black/50 px-3 py-2.5 font-mono text-[11px] break-all text-emerald-300">
                  {typeof window !== "undefined" ? `${window.location.origin}/mcp` : "/mcp"}
                </div>
              </div>
              <button
                type="button"
                onClick={copyMcpUrl}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-[12px] font-semibold text-white transition hover:bg-white/[0.12]"
              >
                {copiedMcp ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied endpoint
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy MCP URL
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Auth & Eval Token */}
          <form onSubmit={handleAuthSubmit} className="glass-panel rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#FF8243]" />
              <h3 className="font-display text-[15px] font-bold text-white">
                Session &amp; Authentication
              </h3>
            </div>
            <div className="mt-3 inline-flex rounded-xl border border-white/[0.08] bg-black/40 p-1">
              {(["eval", "login", "signup"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setAuthTab(t)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-[12px] font-medium transition",
                    authTab === t
                      ? "bg-[#FF642E] font-semibold text-[#0B0706]"
                      : "text-zinc-400 hover:text-white"
                  )}
                >
                  {t === "eval" ? "Fresh eval session" : t === "login" ? "Log in" : "Sign up"}
                </button>
              ))}
            </div>

            {authTab === "eval" ? (
              <p className="mt-3 text-[12px] leading-relaxed text-[#A69E96]">
                Creates a brand-new isolated user via{" "}
                <code className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-[1px] font-mono text-[11px] text-[#FFB088]">
                  POST /api/eval/token
                </code>{" "}
                with the diet, allergens, city, and budget configured above.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {authTab === "signup" && (
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name"
                    className="rounded-xl border border-white/[0.1] bg-black/40 px-3 py-2 text-[12.5px] text-white placeholder:text-zinc-600 outline-none focus:border-[#FF642E]/60 sm:col-span-2"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="rounded-xl border border-white/[0.1] bg-black/40 px-3 py-2 text-[12.5px] text-white placeholder:text-zinc-600 outline-none focus:border-[#FF642E]/60"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (8+ characters)"
                  className="rounded-xl border border-white/[0.1] bg-black/40 px-3 py-2 text-[12.5px] text-white placeholder:text-zinc-600 outline-none focus:border-[#FF642E]/60"
                />
              </div>
            )}

            <button
              type="submit"
              className="mt-4 rounded-xl border border-white/15 bg-white/[0.08] px-4 py-2 text-[12.5px] font-semibold text-white transition hover:border-[#FF642E]/50 hover:bg-[#FF642E]/20"
            >
              {authTab === "eval"
                ? "Mint fresh eval token"
                : authTab === "login"
                  ? "Sign in"
                  : "Create account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
