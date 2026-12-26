"use client";

import React, { useEffect, useState } from "react";
import { Check, KeyRound, MapPin, Plus, ShieldCheck, Trash2 } from "lucide-react";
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

  useEffect(() => {
    if (!profile) return;
    setDiet(profile.diet);
    setCity(profile.city);
    setAllergens(profile.allergens || []);
    setBudget(profile.budget ? String(profile.budget) : "");
  }, [profile]);

  // Address creation
  const [addrLine, setAddrLine] = useState("");
  const [addrArea, setAddrArea] = useState("");
  const [addrPin, setAddrPin] = useState("560038");

  // Auth modal tabs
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
      setSavedMsg("Safety profile saved. All searches, carts, and MCP calls updated.");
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
        setSavedMsg("Fresh isolated eval session created via POST /api/eval/token.");
      } else if (authTab === "login") {
        const res = await loginUser({ email, password });
        onAuthenticated(res.token, res.profile);
        setSavedMsg("Logged in successfully.");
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

  return (
    <div className="flex h-full flex-col bg-[#FAF8F5]">
      <div className="border-b border-[#E8E1D7] bg-white px-6 py-5">
        <h2 className="text-xl font-extrabold tracking-tight text-[#1B1815]">
          Profile, Dietary Rules &amp; Session
        </h2>
        <p className="text-xs text-[#6F655C]">
          Backend-enforced restrictions applied to both Twiggy Genie Chat and remote MCP clients
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {savedMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
              <Check className="h-4 w-4" />
              {savedMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Dietary & Allergen Safety Form */}
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#FC5A2B]" />
              <h3 className="text-sm font-bold text-[#1B1815]">Dietary &amp; Allergen Guardrails</h3>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5B524A]">
                  Diet Classification
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {DIET_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDiet(d)}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-xs font-semibold transition",
                        diet === d
                          ? "border-[#FC5A2B] bg-[#FFF0EA] text-[#C2410C]"
                          : "border-[#E8E1D7] bg-[#FAF8F5] text-[#5B524A]"
                      )}
                    >
                      {formatDiet(d)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5B524A]">City</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-[#E8E1D7] bg-[#FAF8F5] px-3 py-2 text-xs font-medium outline-none focus:border-[#FC5A2B]"
                  >
                    {SUPPORTED_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5B524A]">
                    Default Budget Cap (₹, optional)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={100000}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="e.g. 500 (leave blank for no cap)"
                    className="w-full rounded-xl border border-[#E8E1D7] bg-[#FAF8F5] px-3 py-2 text-xs outline-none focus:border-[#FC5A2B]"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-[#5B524A]">
                Allergen Exclusions (strictly blocked server-side)
              </label>
              <div className="flex flex-wrap gap-2">
                {SUPPORTED_ALLERGENS.map((alg) => {
                  const selected = allergens.includes(alg);
                  return (
                    <button
                      key={alg}
                      type="button"
                      onClick={() => toggleAllergen(alg)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-semibold transition",
                        selected
                          ? "border-red-300 bg-red-50 text-red-700"
                          : "border-[#E8E1D7] bg-[#FAF8F5] text-[#6F655C]"
                      )}
                    >
                      {selected ? "No " : "+ "}
                      {formatAllergen(alg)}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="mt-5 rounded-xl bg-[#FC5A2B] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#E3471A] disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save Safety Profile"}
            </button>
          </form>

          {/* Saved Delivery Addresses */}
          <div className="rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#FC5A2B]" />
              <h3 className="text-sm font-bold text-[#1B1815]">Delivery Addresses</h3>
            </div>
            <div className="mt-3 space-y-2">
              {(profile?.addresses || []).map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-xl border border-[#EDE6DC] bg-[#FAF8F5] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#1B1815]">
                      {a.label} · {a.city}{" "}
                      {a.is_default && (
                        <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-800">
                          Default
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#6F655C]">
                      {a.line1}, {a.pincode}
                    </p>
                  </div>
                  {(profile?.addresses.length || 0) > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteAddr(a.id)}
                      className="rounded-lg p-1.5 text-[#9B9085] hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={handleAddAddress} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={addrLine}
                onChange={(e) => setAddrLine(e.target.value)}
                placeholder="Street / Flat / Landmark"
                className="rounded-xl border border-[#E8E1D7] bg-[#FAF8F5] px-3 py-2 text-xs outline-none focus:border-[#FC5A2B] sm:col-span-2"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={addrPin}
                  onChange={(e) => setAddrPin(e.target.value)}
                  placeholder="PIN"
                  className="w-full rounded-xl border border-[#E8E1D7] bg-[#FAF8F5] px-3 py-2 text-xs outline-none focus:border-[#FC5A2B]"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#1B1815] px-3 text-white hover:bg-[#312C27]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>

          {/* Session / Auth Switcher */}
          <form
            onSubmit={handleAuthSubmit}
            className="rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#FC5A2B]" />
              <h3 className="text-sm font-bold text-[#1B1815]">Account &amp; Eval Token Switcher</h3>
            </div>
            <div className="mt-3 flex gap-2">
              {(["eval", "login", "signup"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setAuthTab(t)}
                  className={cn(
                    "rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                    authTab === t
                      ? "bg-[#1B1815] text-white"
                      : "bg-[#F3EFE9] text-[#5B524A]"
                  )}
                >
                  {t === "eval" ? "Fresh Eval Session" : t === "login" ? "Login" : "Sign Up"}
                </button>
              ))}
            </div>

            {authTab === "eval" ? (
              <p className="mt-3 text-xs text-[#6F655C]">
                Calls <code className="font-mono text-[#C2410C]">POST /api/eval/token</code> using
                the diet, allergens, city, and budget configured above to mint a fresh isolated user
                session and Bearer token.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {authTab === "signup" && (
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name"
                    className="rounded-xl border border-[#E8E1D7] bg-[#FAF8F5] px-3 py-2 text-xs outline-none focus:border-[#FC5A2B] sm:col-span-2"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="rounded-xl border border-[#E8E1D7] bg-[#FAF8F5] px-3 py-2 text-xs outline-none focus:border-[#FC5A2B]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (8+ chars)"
                  className="rounded-xl border border-[#E8E1D7] bg-[#FAF8F5] px-3 py-2 text-xs outline-none focus:border-[#FC5A2B]"
                />
              </div>
            )}

            <button
              type="submit"
              className="mt-4 rounded-xl border border-[#E8E1D7] bg-[#1B1815] px-4 py-2 text-xs font-bold text-white hover:bg-[#312C27]"
            >
              {authTab === "eval"
                ? "Mint Fresh Eval Token"
                : authTab === "login"
                  ? "Sign In"
                  : "Create Account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
