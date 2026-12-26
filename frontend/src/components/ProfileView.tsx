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
      setSavedMsg("Safety profile updated across chat, cart, and MCP.");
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
    <div className="flex h-full flex-col bg-[#FAFAFA]">
      <div className="shrink-0 border-b border-[#E6E6E9] bg-white/85 px-6 py-4 backdrop-blur-md">
        <h2 className="text-[18px] font-semibold tracking-[-0.025em] text-[#09090B]">
          Safety &amp; Profile
        </h2>
        <p className="text-[12px] text-[#71717A]">
          Server-enforced restrictions applied identically to Genie Chat and remote MCP clients
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {savedMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12.5px] font-medium text-emerald-800">
              <Check className="h-4 w-4 shrink-0" />
              {savedMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12.5px] font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Dietary & Allergen Rules */}
          <form onSubmit={handleSaveProfile} className="card-elevated rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#E5481A]" />
              <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#09090B]">
                Dietary &amp; Allergen Guardrails
              </h3>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[11.5px] font-medium text-[#52525B]">
                  Diet classification
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {DIET_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDiet(d)}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-[12px] font-medium transition",
                        diet === d
                          ? "border-[#09090B] bg-[#09090B] text-white"
                          : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#A1A1AA]"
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
                    className="mb-1 block text-[11.5px] font-medium text-[#52525B]"
                  >
                    City
                  </label>
                  <select
                    id="profile-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[12.5px] font-medium text-[#09090B] outline-none focus:border-[#09090B]"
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
                    className="mb-1 block text-[11.5px] font-medium text-[#52525B]"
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
                    className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[12.5px] text-[#09090B] placeholder:text-[#A1A1AA] outline-none focus:border-[#09090B] tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-2 block text-[11.5px] font-medium text-[#52525B]">
                Blocked allergens (enforced on search, cart, preview &amp; checkout)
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
                          ? "border-red-300 bg-red-50 text-red-700"
                          : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#A1A1AA]"
                      )}
                    >
                      {selected ? "✕ " : "+ "}
                      {formatAllergen(alg)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex justify-end border-t border-[#F1F1F3] pt-4">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#E5481A] px-4 py-2 text-[12.5px] font-semibold text-white transition hover:bg-[#CC3C12] disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save guardrails"}
              </button>
            </div>
          </form>

          {/* Bento row: Addresses + MCP endpoint */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            <div className="card-elevated rounded-2xl p-5 lg:col-span-3">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#E5481A]" />
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#09090B]">
                  Delivery addresses
                </h3>
              </div>
              <div className="mt-3 space-y-2">
                {(profile?.addresses || []).map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-xl border border-[#E6E6E9] bg-[#FAFAFA] px-3.5 py-2.5 text-[12px]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#09090B]">
                        {a.label} · {a.city}{" "}
                        {a.is_default && (
                          <span className="ml-1 rounded bg-emerald-100 px-1.5 py-[1px] text-[9.5px] font-semibold text-emerald-800">
                            Default
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-[#71717A]">
                        {a.line1}, {a.pincode}
                      </p>
                    </div>
                    {(profile?.addresses.length || 0) > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAddr(a.id)}
                        aria-label="Delete address"
                        className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-red-50 hover:text-red-600"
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
                  className="min-w-0 flex-1 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[12px] outline-none focus:border-[#09090B]"
                />
                <input
                  type="text"
                  value={addrPin}
                  onChange={(e) => setAddrPin(e.target.value)}
                  placeholder="PIN"
                  className="w-20 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-2 text-[12px] outline-none focus:border-[#09090B] tabular-nums"
                />
                <button
                  type="submit"
                  aria-label="Add address"
                  className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[#09090B] px-3 text-white transition hover:bg-[#E5481A]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="card-elevated flex flex-col justify-between rounded-2xl p-5 lg:col-span-2">
              <div>
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#09090B]">
                  Connect MCP Client
                </h3>
                <p className="mt-1 text-[12px] leading-relaxed text-[#71717A]">
                  Use this Streamable HTTP endpoint in Claude Desktop, Cursor, or MCP Inspector with a
                  Bearer token from <code className="font-mono text-[#09090B]">/api/eval/token</code>.
                </p>
                <div className="mt-3 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 font-mono text-[11px] break-all text-[#09090B]">
                  {typeof window !== "undefined" ? `${window.location.origin}/mcp` : "/mcp"}
                </div>
              </div>
              <button
                type="button"
                onClick={copyMcpUrl}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[12px] font-medium text-[#09090B] transition hover:bg-[#F4F4F5]"
              >
                {copiedMcp ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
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

          {/* Account & Eval Token Switcher */}
          <form onSubmit={handleAuthSubmit} className="card-elevated rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#E5481A]" />
              <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#09090B]">
                Session &amp; Authentication
              </h3>
            </div>
            <div className="mt-3 inline-flex rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] p-0.5">
              {(["eval", "login", "signup"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setAuthTab(t)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-[12px] font-medium transition",
                    authTab === t
                      ? "bg-white text-[#09090B] shadow-[0_1px_2px_rgba(9,9,11,0.06)]"
                      : "text-[#52525B] hover:text-[#09090B]"
                  )}
                >
                  {t === "eval" ? "Fresh eval session" : t === "login" ? "Log in" : "Sign up"}
                </button>
              ))}
            </div>

            {authTab === "eval" ? (
              <p className="mt-3 text-[12px] leading-relaxed text-[#71717A]">
                Provisions an isolated user via{" "}
                <code className="rounded border border-[#E4E4E7] bg-[#F4F4F5] px-1.5 py-[1px] font-mono text-[11px] text-[#09090B]">
                  POST /api/eval/token
                </code>{" "}
                using the diet, allergens, city, and budget selected above.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {authTab === "signup" && (
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name"
                    className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[12.5px] outline-none focus:border-[#09090B] sm:col-span-2"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[12.5px] outline-none focus:border-[#09090B]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (8+ characters)"
                  className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[12.5px] outline-none focus:border-[#09090B]"
                />
              </div>
            )}

            <button
              type="submit"
              className="mt-4 rounded-lg bg-[#09090B] px-4 py-2 text-[12.5px] font-semibold text-white transition hover:bg-[#E5481A]"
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
