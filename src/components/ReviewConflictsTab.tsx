"use client";

import { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Lock,
  Quote,
  RotateCcw,
} from "lucide-react";
import {
  ConfirmedItem,
  ConflictItem,
  DecisionOption,
  MissingDecision,
  UnclearItem,
  UserDecision,
} from "@/lib/types";

interface ReviewConflictsTabProps {
  confirmedItems: ConfirmedItem[];
  unclearItems: UnclearItem[];
  missingDecisions: MissingDecision[];
  conflicts: ConflictItem[];
  userDecisions: Record<string, UserDecision>;
  activeItemId: string | null;
  onHoverItem: (id: string | null) => void;
  onResolve: (params: {
    id: string;
    targetType: "UNCLEAR" | "MISSING" | "CONFLICT";
    area: string;
    title: string;
    decisionText: string;
  }) => void;
  onUnlock: (id: string) => void;
}

function InlineResolveBox({
  itemId,
  options,
  existingDecision,
  onLock,
  onUnlock,
}: {
  itemId: string;
  options?: DecisionOption[];
  existingDecision?: UserDecision;
  onLock: (decisionText: string) => void;
  onUnlock: (id: string) => void;
}) {
  const [draft, setDraft] = useState(existingDecision?.decisionText ?? "");

  if (existingDecision) {
    return (
      <div className="mt-2.5 rounded-lg border border-indigo-200 bg-indigo-50/80 px-2.5 py-1.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
              <Lock className="h-2.5 w-2.5" />
              User-Decided
            </span>
            <span className="text-[11px] text-indigo-700 font-medium">
              Linked deliverables unblocked
            </span>
          </div>
          <p className="text-xs text-indigo-950 font-medium mt-1">
            {existingDecision.decisionText}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onUnlock(itemId)}
          className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          Reopen
        </button>
      </div>
    );
  }

  return (
    <div className="mt-2.5 space-y-2">
      {options && options.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Quick choices (1-click lock)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {options.map((opt, idx) => (
              <button
                key={`${itemId}-opt-${idx}`}
                type="button"
                onClick={() => onLock(opt.decision)}
                title={
                  opt.tradeoff
                    ? `${opt.decision} (${opt.tradeoff})`
                    : opt.decision
                }
                className="text-left rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 hover:border-[#0F2132] hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span className="block text-[11px] font-semibold text-[#0F2132]">
                  {opt.label}
                </span>
                {opt.tradeoff && (
                  <span className="block text-[10px] text-slate-500 leading-snug mt-0.5">
                    {opt.tradeoff}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) {
            onLock(draft.trim());
          }
        }}
        className="flex flex-col sm:flex-row gap-1.5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Or type a custom decision to lock & unblock deliverables..."
          className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#0F2132] placeholder:text-slate-400 focus:border-[#0F2132] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F2132] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#19334d] disabled:opacity-40 disabled:cursor-not-allowed shrink-0 cursor-pointer"
        >
          <Lock className="h-3 w-3" />
          Resolve &amp; Lock
        </button>
      </form>
    </div>
  );
}

export function ReviewConflictsTab({
  confirmedItems,
  unclearItems,
  missingDecisions,
  conflicts,
  userDecisions,
  activeItemId,
  onHoverItem,
  onResolve,
  onUnlock,
}: ReviewConflictsTabProps) {
  return (
    <div className="space-y-4">
      {/* Conflicts Section — Hidden completely when empty */}
      {conflicts.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center gap-1.5">
            <AlertOctagon className="h-4 w-4 text-red-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-red-800">
              Conflicts Detected ({conflicts.length})
            </h3>
          </div>

          <div className="space-y-2">
            {conflicts.map((cf) => {
              const resolved = userDecisions[cf.id];
              const isHighlighted = activeItemId === cf.id;
              return (
                <div
                  key={cf.id}
                  id={`review-card-${cf.id}`}
                  onMouseEnter={() => onHoverItem(cf.id)}
                  onMouseLeave={() => onHoverItem(null)}
                  className={`rounded-xl border p-3 transition-all ${
                    resolved
                      ? "border-indigo-200 bg-indigo-50/30"
                      : "border-red-200 bg-red-50/50"
                  } ${isHighlighted ? "ring-2 ring-red-500/40" : ""}`}
                >
                  <p className="text-sm font-semibold text-[#0F2132]">
                    {cf.summary}
                  </p>
                  <div className="mt-1.5 grid sm:grid-cols-2 gap-2">
                    <div className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs">
                      <span className="text-[10px] font-bold uppercase text-red-600">
                        Quote A
                      </span>
                      <p className="text-[#0F2132] mt-0.5">
                        &ldquo;{cf.span_a.quote}&rdquo;
                      </p>
                    </div>
                    <div className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs">
                      <span className="text-[10px] font-bold uppercase text-red-600">
                        Quote B
                      </span>
                      <p className="text-[#0F2132] mt-0.5">
                        &ldquo;{cf.span_b.quote}&rdquo;
                      </p>
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    <span className="font-semibold">Ask to resolve:</span>{" "}
                    {cf.resolution_question}
                  </p>
                  <InlineResolveBox
                    itemId={cf.id}
                    options={cf.suggested_options}
                    existingDecision={resolved}
                    onLock={(decisionText) =>
                      onResolve({
                        id: cf.id,
                        targetType: "CONFLICT",
                        area: "Contradiction",
                        title: cf.summary,
                        decisionText,
                      })
                    }
                    onUnlock={onUnlock}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Confirmed Requirements */}
      <section className="space-y-2">
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
            Confirmed &amp; Quote-Verified ({confirmedItems.length})
          </h3>
        </div>

        {confirmedItems.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
            No requirements had verbatim quote support yet. Review missing decisions
            below before committing to scope.
          </p>
        ) : (
          <div className="space-y-2">
            {confirmedItems.map((item) => {
              const isHighlighted = activeItemId === item.id;
              return (
                <div
                  key={item.id}
                  id={`review-card-${item.id}`}
                  onMouseEnter={() => onHoverItem(item.id)}
                  onMouseLeave={() => onHoverItem(null)}
                  className={`rounded-xl border border-emerald-200 bg-white p-3 transition-all ${
                    isHighlighted ? "ring-2 ring-emerald-500/40 bg-emerald-50/30" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      Confirmed
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      {item.area}
                    </span>
                  </div>
                  <h4 className="text-sm font-semibold text-[#0F2132] mt-1">
                    {item.title}
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">{item.detail}</p>

                  {item.spans.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {item.spans.map((sp) => (
                        <span
                          key={`${sp.start}-${sp.end}`}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-900"
                        >
                          <Quote className="h-2.5 w-2.5 shrink-0" />
                          <span>&ldquo;{sp.quote}&rdquo;</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Unclear Wording — Hidden completely when empty */}
      {unclearItems.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center gap-1.5">
            <HelpCircle className="h-4 w-4 text-amber-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900">
              Unclear Wording ({unclearItems.length})
            </h3>
          </div>

          <div className="space-y-2">
            {unclearItems.map((item) => {
              const resolved = userDecisions[item.id];
              const isHighlighted = activeItemId === item.id;
              return (
                <div
                  key={item.id}
                  id={`review-card-${item.id}`}
                  onMouseEnter={() => onHoverItem(item.id)}
                  onMouseLeave={() => onHoverItem(null)}
                  className={`rounded-xl border p-3 transition-all ${
                    resolved
                      ? "border-indigo-200 bg-white"
                      : "border-amber-200 bg-amber-50/35"
                  } ${isHighlighted ? "ring-2 ring-amber-500/40" : ""}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white ${
                        resolved ? "bg-indigo-600" : "bg-amber-600"
                      }`}
                    >
                      {resolved ? "Resolved" : "Unclear"}
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      {item.area}
                    </span>
                    {item.downgraded_from_confirmed && (
                      <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                        Downgraded by Quote Gate
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-semibold text-[#0F2132] mt-1">
                    {item.title}
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">{item.why_unclear}</p>

                  {item.spans.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {item.spans.map((sp) => (
                        <span
                          key={`${sp.start}-${sp.end}`}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-white px-2 py-0.5 text-[11px] text-amber-950"
                        >
                          <Quote className="h-2.5 w-2.5 shrink-0" />
                          <span>&ldquo;{sp.quote}&rdquo;</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <InlineResolveBox
                    itemId={item.id}
                    options={item.suggested_options}
                    existingDecision={resolved}
                    onLock={(decisionText) =>
                      onResolve({
                        id: item.id,
                        targetType: "UNCLEAR",
                        area: item.area,
                        title: item.title,
                        decisionText,
                      })
                    }
                    onUnlock={onUnlock}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Missing Decisions */}
      <section className="space-y-2">
        <div className="flex items-center gap-1.5">
          <AlertTriangle className="h-4 w-4 text-red-600" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-red-900">
            Decisions Still Needed ({missingDecisions.length})
          </h3>
        </div>

        {missingDecisions.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
            No open missing decisions flagged.
          </p>
        ) : (
          <div className="space-y-2">
            {missingDecisions.map((item) => {
              const resolved = userDecisions[item.id];
              return (
                <div
                  key={item.id}
                  id={`review-card-${item.id}`}
                  className={`rounded-xl border p-3 ${
                    resolved
                      ? "border-indigo-200 bg-white"
                      : "border-red-200 bg-red-50/30"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white ${
                        resolved ? "bg-indigo-600" : "bg-red-600"
                      }`}
                    >
                      {resolved ? "Resolved" : "Missing"}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {item.area}
                    </span>
                  </div>
                  <h4 className="text-sm font-semibold text-[#0F2132] mt-1">
                    {item.title}
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">{item.impact}</p>

                  <InlineResolveBox
                    itemId={item.id}
                    options={item.suggested_options}
                    existingDecision={resolved}
                    onLock={(decisionText) =>
                      onResolve({
                        id: item.id,
                        targetType: "MISSING",
                        area: item.area,
                        title: item.title,
                        decisionText,
                      })
                    }
                    onUnlock={onUnlock}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
