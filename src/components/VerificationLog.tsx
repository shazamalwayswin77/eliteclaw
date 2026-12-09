"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ShieldAlert, ShieldCheck } from "lucide-react";
import { VerificationLog as VerificationLogType } from "@/lib/types";

interface VerificationLogProps {
  log: VerificationLogType;
}

export function VerificationLog({ log }: VerificationLogProps) {
  const [expanded, setExpanded] = useState(false);
  const hasRejections = log.rejected_quotes.length > 0 || log.downgraded_items_count > 0 || log.dropped_conflicts_count > 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          {hasRejections ? (
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
          ) : (
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0F2132] truncate">
              Verification Gate Log
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {log.verified_quotes_count}/{log.total_quotes_proposed} quotes verified ·{" "}
              {(log.latency_ms / 1000).toFixed(1)}s · {log.provider}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 shrink-0">
          {expanded ? "Hide" : "Inspect"}
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Model Used
              </p>
              <p className="font-mono-code text-[11px] text-[#0F2132] truncate mt-0.5">
                {log.model}
              </p>
            </div>
            <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Quotes Verified
              </p>
              <p className="font-semibold text-[#0F2132] mt-0.5">
                {log.verified_quotes_count} of {log.total_quotes_proposed} proposed
              </p>
            </div>
            <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Downgraded Claims
              </p>
              <p className="font-semibold text-[#0F2132] mt-0.5">
                {log.downgraded_items_count}
              </p>
            </div>
            <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Route / Repair
              </p>
              <p className="font-semibold text-[#0F2132] mt-0.5">
                {log.used_fallback ? "Fallback" : "Primary"}
                {log.repair_attempted ? " · JSON repaired" : ""}
              </p>
            </div>
          </div>

          {log.rejected_quotes.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5">
              <p className="text-[11px] font-semibold text-amber-900 mb-1">
                Rejected / Unmatched Quotes ({log.rejected_quotes.length})
              </p>
              <ul className="space-y-1">
                {log.rejected_quotes.map((q, i) => (
                  <li
                    key={`${q}-${i}`}
                    className="font-mono-code text-[11px] text-amber-800 break-words"
                  >
                    ✕ &ldquo;{q}&rdquo;
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(log.ungrounded_brief_fields?.length ?? 0) > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5">
              <p className="text-[11px] font-semibold text-amber-900 mb-1">
                Ungrounded Brief Fields Reset to &ldquo;To be confirmed&rdquo;
              </p>
              <p className="font-mono-code text-[11px] text-amber-800 break-words">
                {log.ungrounded_brief_fields?.join(", ")}
              </p>
            </div>
          )}

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Deterministic Checks
            </p>
            <ul className="space-y-1 text-[11px] text-slate-600">
              {log.checks_passed.map((check) => (
                <li key={check} className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 shrink-0" />
                  <span>{check}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
