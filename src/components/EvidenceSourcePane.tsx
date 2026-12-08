"use client";

import { AlertTriangle, CheckCircle2, HelpCircle } from "lucide-react";
import {
  DecisionArea,
  HighlightKind,
  HighlightSegment,
  SpecificationCoverage,
  VerificationLog as VerificationLogType,
} from "@/lib/types";
import { VerificationLog } from "./VerificationLog";

interface EvidenceSourcePaneProps {
  segments: HighlightSegment[];
  decisionAreas: DecisionArea[];
  coverage: SpecificationCoverage;
  resolvedCount: number;
  verificationLog: VerificationLogType;
  activeItemId: string | null;
  onHoverItem: (itemId: string | null) => void;
  onSelectItem: (itemId: string) => void;
}

const SEGMENT_BASE: Record<HighlightKind, string> = {
  PLAIN: "",
  CONFIRMED:
    "bg-emerald-100/80 text-emerald-950 border-b-2 border-emerald-500/80 rounded-[3px] px-0.5 cursor-pointer transition-colors",
  UNCLEAR:
    "bg-amber-100/90 text-amber-950 border-b-2 border-amber-500/80 rounded-[3px] px-0.5 cursor-pointer transition-colors",
  CONFLICT:
    "bg-red-100/95 text-red-950 border-b-2 border-red-600 border-dashed rounded-[3px] px-0.5 cursor-pointer transition-colors font-medium",
};

const SEGMENT_ACTIVE: Record<HighlightKind, string> = {
  PLAIN: "",
  CONFIRMED: "bg-emerald-300 ring-2 ring-emerald-600/60",
  UNCLEAR: "bg-amber-300 ring-2 ring-amber-600/60",
  CONFLICT: "bg-red-300 ring-2 ring-red-700/70",
};

function DecisionAreaRow({ area }: { area: DecisionArea }) {
  const badgeStyle = {
    COVERED: "bg-emerald-100 text-emerald-800 border-emerald-200",
    UNCLEAR: "bg-amber-100 text-amber-900 border-amber-200",
    MISSING: "bg-red-100 text-red-800 border-red-200",
  }[area.status];

  const rowBorder = {
    COVERED: "border-slate-200 bg-slate-50/40",
    UNCLEAR: "border-amber-200/80 bg-amber-50/25",
    MISSING: "border-red-200/80 bg-red-50/25",
  }[area.status];

  const Icon = {
    COVERED: CheckCircle2,
    UNCLEAR: HelpCircle,
    MISSING: AlertTriangle,
  }[area.status];

  const iconColor = {
    COVERED: "text-emerald-600",
    UNCLEAR: "text-amber-600",
    MISSING: "text-red-600",
  }[area.status];

  return (
    <div className={`rounded-lg border px-3 py-2 ${rowBorder}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon className={`h-3.5 w-3.5 shrink-0 ${iconColor}`} />
          <span className="text-xs font-semibold text-[#0F2132]">
            {area.name}
          </span>
        </div>
        <span
          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide shrink-0 ${badgeStyle}`}
        >
          {area.status}
        </span>
      </div>
      <p className="text-[11px] leading-relaxed text-slate-600 mt-1">
        {area.summary}
      </p>
    </div>
  );
}

export function EvidenceSourcePane({
  segments,
  decisionAreas,
  coverage,
  resolvedCount,
  verificationLog,
  activeItemId,
  onHoverItem,
  onSelectItem,
}: EvidenceSourcePaneProps) {
  return (
    <div className="space-y-3.5">
      {/* Original Request Highlighted Source */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-100 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Original Request
            </p>
            <p className="text-[11px] text-slate-400">
              Click or hover any highlight to inspect linked requirement
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-medium">
            <span className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800 border border-emerald-200">
              Confirmed
            </span>
            <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-amber-800 border border-amber-200">
              Unclear
            </span>
            <span className="inline-flex items-center rounded bg-red-50 px-1.5 py-0.5 text-red-800 border border-red-200">
              Conflict
            </span>
          </div>
        </div>

        <div className="p-3.5 max-h-60 overflow-y-auto text-[14px] leading-relaxed text-[#0F2132] whitespace-pre-wrap break-words">
          {segments.map((seg) => {
            if (seg.kind === "PLAIN") {
              return <span key={`${seg.start}-${seg.end}`}>{seg.text}</span>;
            }
            const isActive =
              activeItemId !== null && seg.item_ids.includes(activeItemId);
            const primaryId = seg.item_ids[0] ?? null;

            return (
              <mark
                key={`${seg.start}-${seg.end}`}
                onMouseEnter={() => onHoverItem(primaryId)}
                onMouseLeave={() => onHoverItem(null)}
                onClick={() => primaryId && onSelectItem(primaryId)}
                title={`Linked item (${seg.kind}) [${seg.start}:${seg.end}]`}
                className={`${SEGMENT_BASE[seg.kind]} ${
                  isActive ? SEGMENT_ACTIVE[seg.kind] : ""
                }`}
              >
                {seg.text}
              </mark>
            );
          })}
        </div>
      </section>

      {/* Dynamic Decision Areas Strip */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Decision Areas
            </p>
            <p className="text-xs font-semibold text-[#0F2132] mt-0.5">
              {coverage.covered_areas} / {coverage.total_areas} areas covered
              {resolvedCount > 0 ? ` (${resolvedCount} user-decided)` : ""}
            </p>
          </div>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              coverage.open_blockers === 0
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            {coverage.open_blockers === 0
              ? "0 Open Blockers"
              : `${coverage.open_blockers} Open Blocker${
                  coverage.open_blockers === 1 ? "" : "s"
                }`}
          </span>
        </div>

        <div className="space-y-1.5">
          {decisionAreas.map((area) => (
            <DecisionAreaRow key={area.id} area={area} />
          ))}
        </div>
      </section>

      {/* Expandable Deterministic Quote Gate Log */}
      <VerificationLog log={verificationLog} />
    </div>
  );
}
