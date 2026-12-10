"use client";

import type {
  DecisionArea,
  DecisionAreaStatus,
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

const MARK_STYLES: Record<
  Exclude<HighlightKind, "PLAIN">,
  { base: string; active: string }
> = {
  CONFIRMED: {
    base: "bg-[#ECFDF5] border-b-2 border-[#16A34A] text-[#141413]",
    active: "bg-[#D1FAE5] border-b-2 border-[#15803D] ring-2 ring-[#16A34A]/35",
  },
  UNCLEAR: {
    base: "bg-[#FEF9EC] border-b-2 border-[#D97706] text-[#141413]",
    active: "bg-[#FDE68A]/70 border-b-2 border-[#B45309] ring-2 ring-[#D97706]/35",
  },
  CONFLICT: {
    base: "bg-[#FEF2F2] border-b-2 border-[#DC2626] text-[#141413]",
    active: "bg-[#FECACA]/75 border-b-2 border-[#B91C1C] ring-2 ring-[#DC2626]/35",
  },
};

const AREA_STATUS_META: Record<
  DecisionAreaStatus,
  { label: string; dot: string; pill: string }
> = {
  COVERED: {
    label: "Covered",
    dot: "bg-[#16A34A]",
    pill: "border-[#BBF7D0] bg-[#ECFDF5] text-[#166534]",
  },
  UNCLEAR: {
    label: "Needs clarity",
    dot: "bg-[#D97706]",
    pill: "border-[#F3D8A6] bg-[#FEF9EC] text-[#92400E]",
  },
  MISSING: {
    label: "Missing",
    dot: "bg-[#DC2626]",
    pill: "border-[#F5C2C0] bg-[#FEF2F2] text-[#991B1B]",
  },
};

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
  const coveragePct =
    coverage.total_areas > 0
      ? Math.round((coverage.covered_areas / coverage.total_areas) * 100)
      : 0;

  return (
    <div className="space-y-4">
      <section className="br-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-[#141413]">Original Request</h2>
          <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#57554E]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
              Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#D97706]" />
              Unclear
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#DC2626]" />
              Conflict
            </span>
          </div>
        </div>

        <div className="mt-3 rounded-[12px] border border-[#E7E5DF] bg-[#FAF9F6] p-4 text-[14px] leading-[1.7] text-[#141413] whitespace-pre-wrap break-words">
          {segments.map((seg, idx) => {
            if (seg.kind === "PLAIN") {
              return <span key={`${seg.start}-${idx}`}>{seg.text}</span>;
            }
            const primaryId = seg.item_ids[0] ?? null;
            const isActive = Boolean(activeItemId && seg.item_ids.includes(activeItemId));
            const styleSet = MARK_STYLES[seg.kind];

            return (
              <mark
                key={`${seg.start}-${idx}`}
                role={primaryId ? "button" : undefined}
                tabIndex={primaryId ? 0 : undefined}
                onMouseEnter={() => primaryId && onHoverItem(primaryId)}
                onMouseLeave={() => onHoverItem(null)}
                onClick={() => primaryId && onSelectItem(primaryId)}
                onKeyDown={(e) => {
                  if (primaryId && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onSelectItem(primaryId);
                  }
                }}
                className={`rounded-[3px] px-0.5 transition-colors duration-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${
                  isActive ? styleSet.active : styleSet.base
                }`}
              >
                {seg.text}
              </mark>
            );
          })}
        </div>

        <p className="mt-2.5 text-[13px] text-[#57554E]">
          Click or hover any highlighted phrase to inspect its matching review card.
        </p>
      </section>

      <section className="br-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-[#141413]">Decision Areas</h2>
          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] font-medium br-nums">
            <span className="rounded-full border border-[#E7E5DF] bg-[#FAF9F6] px-2.5 py-0.5 text-[#141413]">
              {coverage.covered_areas}/{coverage.total_areas} covered
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 ${
                coverage.open_blockers > 0
                  ? "border-[#F3D8A6] bg-[#FEF9EC] text-[#92400E]"
                  : "border-[#BBF7D0] bg-[#ECFDF5] text-[#166534]"
              }`}
            >
              {coverage.open_blockers} open
            </span>
            {resolvedCount > 0 && (
              <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[#1E40AF]">
                {resolvedCount} decided
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 h-1.5 w-full rounded-full bg-[#ECEAE4] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#16A34A] transition-[width] duration-300"
            style={{ width: `${coveragePct}%` }}
          />
        </div>

        {decisionAreas.length > 0 ? (
          <ul className="mt-3.5 space-y-2">
            {decisionAreas.map((area) => {
              const meta = AREA_STATUS_META[area.status];
              return (
                <li
                  key={area.id}
                  className="br-subcard bg-[#FAF9F6] px-3.5 py-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[14px] font-medium text-[#141413]">
                      {area.name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium shrink-0 ${meta.pill}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                      {meta.label}
                    </span>
                  </div>
                  {area.summary && (
                    <p className="mt-1 text-[13px] leading-snug text-[#57554E]">
                      {area.summary}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-[13px] text-[#57554E]">No decision areas extracted.</p>
        )}
      </section>

      <VerificationLog log={verificationLog} />
    </div>
  );
}
