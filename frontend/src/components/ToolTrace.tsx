"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  ShieldAlert,
  Terminal,
  XCircle,
} from "lucide-react";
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
    <div className="mb-3.5 rounded-xl border border-[#E6E6E9] bg-[#FAFAFA] p-2.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="inline-flex items-center gap-1.5 text-[10.5px] font-medium tracking-wide text-[#71717A] uppercase">
          <Terminal className="h-3 w-3 text-[#52525B]" />
          <span>MCP Trace</span>
          {steps.length > 0 && (
            <span className="rounded bg-[#ECECEF] px-1.5 py-[1px] font-mono text-[9.5px] font-semibold text-[#3F3F46] tabular-nums normal-case">
              {steps.length} call{steps.length > 1 ? "s" : ""} · {totalMs}ms
            </span>
          )}
        </div>
        {ignoredInjection && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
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
                "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[11px] transition-all focus-visible:ring-2 focus-visible:ring-[#E5481A]/30 focus-visible:outline-none",
                step.ok
                  ? isOpen
                    ? "border-[#09090B] bg-[#09090B] text-white"
                    : "border-[#E4E4E7] bg-white text-[#18181B] hover:border-[#A1A1AA]"
                  : "border-red-200 bg-red-50 text-red-700 hover:border-red-300"
              )}
            >
              {step.ok ? (
                <CheckCircle2
                  className={cn("h-3 w-3 shrink-0", isOpen ? "text-emerald-400" : "text-emerald-600")}
                />
              ) : (
                <XCircle className="h-3 w-3 shrink-0 text-red-600" />
              )}
              <span>{step.tool}</span>
              {step.latency_ms !== undefined && (
                <span
                  className={cn(
                    "text-[10px] tabular-nums",
                    isOpen ? "text-zinc-400" : "text-[#71717A]"
                  )}
                >
                  {step.latency_ms}ms
                </span>
              )}
              <ChevronDown
                className={cn(
                  "h-3 w-3 opacity-60 transition-transform duration-150",
                  isOpen && "rotate-180"
                )}
              />
            </button>
          );
        })}

        {waitingForConfirmation && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#FAD4C7] bg-[#FEF3EF] px-2 py-1 font-mono text-[11px] font-medium text-[#CC3C12]">
            <Clock className="h-3 w-3 animate-pulse text-[#E5481A]" />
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
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-2 rounded-lg border border-[#27272A] bg-[#09090B] p-3 font-mono text-[11px] text-zinc-200">
              <div className="mb-1 flex items-center justify-between text-[10px] tracking-wider text-zinc-500 uppercase">
                <span>Arguments · {steps[expandedIdx].tool}</span>
                <span>{steps[expandedIdx].ok ? "200 OK" : "BLOCKED"}</span>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap break-all text-[10.5px] text-amber-200">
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
