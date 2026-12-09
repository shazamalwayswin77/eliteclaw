"use client";

import { useState } from "react";
import { AlertTriangle, Check, ChevronDown, ChevronUp, ShieldCheck } from "lucide-react";
import type { VerificationLog as VerificationLogType } from "@/lib/types";

interface VerificationLogProps {
  log: VerificationLogType;
}

export function VerificationLog({ log }: VerificationLogProps) {
  const [open, setOpen] = useState(false);

  const latencySec =
    log.latency_ms >= 1000
      ? `${(log.latency_ms / 1000).toFixed(1)}s`
      : `${log.latency_ms}ms`;

  const ungrounded = log.ungrounded_brief_fields ?? [];
  const hasWarnings =
    log.rejected_quotes.length > 0 ||
    log.downgraded_items_count > 0 ||
    log.dropped_conflicts_count > 0 ||
    ungrounded.length > 0;

  return (
    <div className="br-subcard bg-[#FAF9F6] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F3F1EC] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className="w-4 h-4 text-[#166534] shrink-0" />
          <span className="text-[13px] font-semibold text-[#141413] truncate">
            Verification Gate Log
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 text-[13px] text-[#57554E] br-nums">
          <span>
            {log.verified_quotes_count}/{log.total_quotes_proposed} quotes
          </span>
          <span className="text-[#D6D3CB]">·</span>
          <span>{latencySec}</span>
          {hasWarnings && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F3D8A6] bg-[#FEF9EC] px-2 py-0.5 text-[12px] font-medium text-[#92400E]">
              {log.rejected_quotes.length + log.downgraded_items_count + ungrounded.length} caught
            </span>
          )}
          {open ? (
            <ChevronUp className="w-4 h-4 text-[#57554E]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#57554E]" />
          )}
        </div>
      </button>

      {open && (
        <div className="border-t border-[#E7E5DF] bg-white px-4 py-3.5 space-y-3.5 text-[13px]">
          <div className="grid grid-cols-2 gap-3 rounded-[10px] border border-[#ECEAE4] bg-[#FAF9F6] p-3">
            <div>
              <p className="text-[12px] text-[#57554E]">Provider / model</p>
              <p className="mt-0.5 font-medium text-[#141413] break-all">
                {log.provider} · <span className="font-mono-code text-[12px]">{log.model}</span>
              </p>
            </div>
            <div>
              <p className="text-[12px] text-[#57554E]">Execution</p>
              <p className="mt-0.5 font-medium text-[#141413] br-nums">
                {latencySec}
                {log.used_fallback ? " (fallback)" : ""}
                {log.repair_attempted ? " · JSON repaired" : ""}
              </p>
            </div>
            <div>
              <p className="text-[12px] text-[#57554E]">Quotes verified</p>
              <p className="mt-0.5 font-medium text-[#141413] br-nums">
                {log.verified_quotes_count} of {log.total_quotes_proposed} verbatim
              </p>
            </div>
            <div>
              <p className="text-[12px] text-[#57554E]">Gate interventions</p>
              <p className="mt-0.5 font-medium text-[#141413] br-nums">
                {log.downgraded_items_count} downgraded · {log.dropped_conflicts_count} dropped
              </p>
            </div>
          </div>

          {log.checks_passed.length > 0 && (
            <div>
              <p className="text-[13px] font-medium text-[#141413] mb-1.5">Deterministic checks</p>
              <ul className="space-y-1">
                {log.checks_passed.map((check, i) => (
                  <li key={i} className="flex items-start gap-2 text-[#57554E]">
                    <Check className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />
                    <span>{check}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {log.rejected_quotes.length > 0 && (
            <div className="rounded-[10px] border border-[#F5C2C0] bg-[#FEF2F2] p-3">
              <p className="flex items-center gap-1.5 font-medium text-[#991B1B]">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Rejected unverified quotes ({log.rejected_quotes.length})
              </p>
              <ul className="mt-1.5 space-y-1 text-[#7F1D1D] font-mono-code text-[12px]">
                {log.rejected_quotes.map((q, i) => (
                  <li key={i} className="break-words">
                    &ldquo;{q}&rdquo;
                  </li>
                ))}
              </ul>
            </div>
          )}

          {ungrounded.length > 0 && (
            <div className="rounded-[10px] border border-[#F3D8A6] bg-[#FEF9EC] p-3 text-[#92400E]">
              <p className="font-medium">
                Reset ungrounded brief fields to &ldquo;To be confirmed&rdquo;
              </p>
              <p className="mt-1 text-[#78350F]">{ungrounded.join(", ")}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
