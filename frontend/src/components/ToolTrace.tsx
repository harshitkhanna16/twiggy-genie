"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ChevronDown, Clock, ShieldAlert, Terminal, XCircle } from "lucide-react";
import type { ToolTraceStep } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ToolTrace({
  steps,
  waitingForConfirmation = false,
  ignoredInjection = false,
}: {
  steps: ToolTraceStep[];
  waitingForConfirmation?: boolean;
  ignoredInjection?: boolean;
}) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  if (!steps.length && !waitingForConfirmation && !ignoredInjection) return null;

  const totalMs = Math.round(steps.reduce((acc, s) => acc + (s.latency_ms || 0), 0));

  return (
    <div className="mb-3.5 rounded-xl border border-white/[0.08] bg-black/35 p-2.5 backdrop-blur-md">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-zinc-400 uppercase">
          <Terminal className="h-3 w-3 text-[#FF8243]" />
          <span>Live MCP Execution</span>
          {steps.length > 0 && (
            <span className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-[1px] font-mono text-[9.5px] font-medium text-zinc-300 tabular-nums normal-case">
              {steps.length} call{steps.length > 1 ? "s" : ""} · {totalMs}ms
            </span>
          )}
        </div>
        {ignoredInjection && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300 shadow-[0_0_16px_-4px_rgba(251,191,36,0.45)]">
            <ShieldAlert className="h-3 w-3" />
            Prompt injection neutralized
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {steps.map((step, idx) => {
          const isOpen = expandedIdx === idx;
          return (
            <button
              key={`${step.tool}-${idx}`}
              type="button"
              onClick={() => setExpandedIdx(isOpen ? null : idx)}
              aria-expanded={isOpen}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-all focus-visible:ring-2 focus-visible:ring-[#FF642E]/40 focus-visible:outline-none",
                step.ok
                  ? isOpen
                    ? "border-[#FF642E]/60 bg-[#FF642E]/20 text-white shadow-[0_0_16px_-4px_rgba(255,100,46,0.5)]"
                    : "border-white/10 bg-white/[0.04] text-zinc-200 hover:border-emerald-400/40 hover:bg-emerald-500/10"
                  : "border-rose-400/40 bg-rose-500/15 text-rose-200 hover:border-rose-400/70"
              )}
            >
              {step.ok ? (
                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="h-3 w-3 shrink-0 text-rose-400" />
              )}
              <span>{step.tool}</span>
              {step.latency_ms !== undefined && (
                <span className="text-[10px] text-zinc-500 tabular-nums">{step.latency_ms}ms</span>
              )}
              <ChevronDown
                className={cn("h-3 w-3 opacity-60 transition-transform", isOpen && "rotate-180")}
              />
            </button>
          );
        })}

        {waitingForConfirmation && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF642E]/45 bg-[#FF642E]/15 px-2.5 py-1 font-mono text-[11px] font-medium text-[#FFB088] shadow-[0_0_14px_-4px_rgba(255,100,46,0.5)]">
            <Clock className="h-3 w-3 animate-pulse text-[#FF642E]" />
            awaiting_confirmation
          </span>
        )}
      </div>

      <AnimatePresence initial={false}>
        {expandedIdx !== null && steps[expandedIdx] && (
          <motion.div
            key={`trace-detail-${expandedIdx}`}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden"
          >
            <div className="mt-2.5 rounded-lg border border-white/[0.08] bg-[#060508] p-3 font-mono text-[11px] text-zinc-200">
              <div className="mb-1 flex items-center justify-between text-[10px] tracking-wider text-zinc-500 uppercase">
                <span>Arguments · {steps[expandedIdx].tool}</span>
                <span className={steps[expandedIdx].ok ? "text-emerald-400" : "text-rose-400"}>
                  {steps[expandedIdx].ok ? "VERIFIED" : "BLOCKED"}
                </span>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap break-all text-[10.5px] text-amber-300">
                {JSON.stringify(steps[expandedIdx].arguments, null, 2)}
              </pre>
              <div className="mt-2.5 mb-1 text-[10px] tracking-wider text-zinc-500 uppercase">
                {steps[expandedIdx].ok ? "Response Preview" : "Guardrail Error"}
              </div>
              <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-all text-[10.5px] text-emerald-300">
                {JSON.stringify(
                  steps[expandedIdx].ok ? steps[expandedIdx].data : steps[expandedIdx].error,
                  null,
                  2
                )?.slice(0, 1400)}
              </pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
