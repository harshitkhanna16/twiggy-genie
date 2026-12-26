"use client";

import React, { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Clock, ShieldAlert, Wrench } from "lucide-react";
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

  return (
    <div className="mb-3 rounded-xl border border-[#EAE4DC] bg-[#F7F3EE]/80 p-2.5">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#6F655C] uppercase">
          <Wrench className="h-3 w-3 text-[#FC5A2B]" />
          MCP Tool Execution Trace
        </span>
        {ignoredInjection && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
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
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[11px] transition-all",
                step.ok
                  ? "border-emerald-200 bg-white text-emerald-800 hover:border-emerald-300"
                  : "border-red-200 bg-red-50 text-red-700 hover:border-red-300"
              )}
            >
              {step.ok ? (
                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
              ) : (
                <ShieldAlert className="h-3 w-3 shrink-0 text-red-600" />
              )}
              <span>{step.tool}</span>
              {step.latency_ms !== undefined && (
                <span className="text-[10px] text-[#8B8076]">{step.latency_ms}ms</span>
              )}
              {isOpen ? (
                <ChevronDown className="h-3 w-3 opacity-60" />
              ) : (
                <ChevronRight className="h-3 w-3 opacity-60" />
              )}
            </button>
          );
        })}

        {waitingForConfirmation && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-[#FFF0EA] px-2 py-1 font-mono text-[11px] font-medium text-[#C2410C]">
            <Clock className="h-3 w-3 animate-pulse text-[#FC5A2B]" />
            Waiting for confirmation
          </span>
        )}
      </div>

      {expandedIdx !== null && steps[expandedIdx] && (
        <div className="mt-2 rounded-lg border border-[#E5DDD2] bg-[#1F1C19] p-3 font-mono text-[11px] text-[#EDE7DE]">
          <div className="mb-1 text-[#A79E93]">
            Arguments — {steps[expandedIdx].tool}
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap break-all text-[10.5px] text-amber-200">
            {JSON.stringify(steps[expandedIdx].arguments, null, 2)}
          </pre>
          <div className="mt-2 mb-1 text-[#A79E93]">
            {steps[expandedIdx].ok ? "Result (truncated preview)" : "Error"}
          </div>
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all text-[10.5px] text-emerald-200">
            {JSON.stringify(
              steps[expandedIdx].ok
                ? steps[expandedIdx].data
                : steps[expandedIdx].error,
              null,
              2
            )?.slice(0, 1400)}
          </pre>
        </div>
      )}
    </div>
  );
}
