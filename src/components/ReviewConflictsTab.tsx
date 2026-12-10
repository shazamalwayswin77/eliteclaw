"use client";

import { useState } from "react";
import { AlertTriangle, Check, Lock, RotateCcw } from "lucide-react";
import type {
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
  onHoverItem: (itemId: string | null) => void;
  onResolve: (params: {
    id: string;
    targetType: "UNCLEAR" | "MISSING" | "CONFLICT";
    area: string;
    title: string;
    decisionText: string;
  }) => void;
  onUnlock: (id: string) => void;
}

interface InlineResolveBoxProps {
  itemId: string;
  placeholder: string;
  options?: DecisionOption[];
  resolved?: UserDecision;
  onLock: (decisionText: string) => void;
  onUnlock: () => void;
}

function InlineResolveBox({
  itemId,
  placeholder,
  options,
  resolved,
  onLock,
  onUnlock,
}: InlineResolveBoxProps) {
  const [draft, setDraft] = useState("");

  if (resolved) {
    return (
      <div className="mt-3.5 rounded-[10px] border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-3 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1E40AF]">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>User-Decided</span>
          </div>
          <p className="text-[14px] leading-snug text-[#141413] break-words">
            {resolved.decisionText}
          </p>
        </div>
        <button
          type="button"
          onClick={onUnlock}
          className="br-btn rounded-[8px] border border-[#BFDBFE] bg-white px-3 py-1.5 text-[13px] font-medium text-[#1E40AF] hover:bg-[#DBEAFE]/50 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reopen
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3.5 pt-3.5 border-t border-[#ECEAE4] space-y-3">
      {options && options.length > 0 && (
        <div className="space-y-2">
          <p className="text-[13px] font-medium text-[#57554E]">
            Quick choices (1-click lock)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {options.map((opt, idx) => (
              <button
                key={`${itemId}-opt-${idx}`}
                type="button"
                onClick={() => onLock(opt.decision)}
                className="br-chip rounded-[10px] border border-[#E7E5DF] bg-[#FAF9F6] px-3 py-2 text-left hover:bg-white cursor-pointer"
              >
                <span className="block text-[13px] font-medium text-[#141413]">
                  {opt.label}
                </span>
                {opt.tradeoff && (
                  <span className="mt-0.5 block text-[12.5px] leading-snug text-[#57554E]">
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
          const cleaned = draft.trim();
          if (!cleaned) return;
          onLock(cleaned);
          setDraft("");
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="flex-1 rounded-[10px] border border-[#E7E5DF] bg-[#FAF9F6] px-3.5 py-2 text-[14px] text-[#141413] placeholder:text-[#8A877E] focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="br-btn rounded-[10px] bg-[#141413] px-4 py-2 text-[13px] font-medium text-[#F7F6F2] hover:bg-[#262624] inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Check className="w-3.5 h-3.5" />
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
    <div className="space-y-6">
      {conflicts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-[#141413] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
              Conflicting statements
            </h3>
            <span className="rounded-full border border-[#F5C2C0] bg-[#FEF2F2] px-2.5 py-0.5 text-[12.5px] font-medium text-[#991B1B] br-nums">
              {conflicts.length}
            </span>
          </div>

          <div className="space-y-3">
            {conflicts.map((cf) => {
              const resolved = userDecisions[cf.id];
              const isActive = activeItemId === cf.id;
              return (
                <article
                  key={cf.id}
                  id={`review-card-${cf.id}`}
                  onMouseEnter={() => onHoverItem(cf.id)}
                  onMouseLeave={() => onHoverItem(null)}
                  className={`br-subcard p-4 sm:p-5 transition-[box-shadow,border-color] duration-150 ${
                    resolved
                      ? "border-[#BFDBFE]"
                      : "border-[#F5C2C0]"
                  } ${isActive ? "ring-2 ring-[#1D4ED8]/35" : ""}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-[15px] font-semibold text-[#141413] max-w-[60ch]">
                      {cf.summary}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12.5px] font-medium shrink-0 ${
                        resolved
                          ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
                          : "border-[#F5C2C0] bg-[#FEF2F2] text-[#991B1B]"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          resolved ? "bg-[#1D4ED8]" : "bg-[#DC2626]"
                        }`}
                      />
                      {resolved ? "User-Decided" : "Conflict"}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[13px]">
                    <div className="rounded-[8px] border border-[#E7E5DF] bg-[#FAF9F6] px-3 py-2 text-[#141413]">
                      <span className="block text-[12px] text-[#57554E] mb-0.5">Statement A</span>
                      &ldquo;{cf.span_a.quote}&rdquo;
                    </div>
                    <div className="rounded-[8px] border border-[#E7E5DF] bg-[#FAF9F6] px-3 py-2 text-[#141413]">
                      <span className="block text-[12px] text-[#57554E] mb-0.5">Statement B</span>
                      &ldquo;{cf.span_b.quote}&rdquo;
                    </div>
                  </div>

                  <p className="mt-3 text-[14px] leading-relaxed text-[#57554E]">
                    {cf.resolution_question}
                  </p>

                  <InlineResolveBox
                    itemId={cf.id}
                    placeholder="Choose which requirement holds..."
                    options={cf.suggested_options}
                    resolved={resolved}
                    onLock={(decisionText) =>
                      onResolve({
                        id: cf.id,
                        targetType: "CONFLICT",
                        area: "Conflict Resolution",
                        title: cf.summary,
                        decisionText,
                      })
                    }
                    onUnlock={() => onUnlock(cf.id)}
                  />
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold text-[#141413]">Confirmed requirements</h3>
          <span className="rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[12.5px] font-medium text-[#166534] br-nums">
            {confirmedItems.length}
          </span>
        </div>

        {confirmedItems.length > 0 ? (
          <div className="space-y-2.5">
            {confirmedItems.map((item) => {
              const isActive = activeItemId === item.id;
              return (
                <article
                  key={item.id}
                  id={`review-card-${item.id}`}
                  onMouseEnter={() => onHoverItem(item.id)}
                  onMouseLeave={() => onHoverItem(null)}
                  className={`br-subcard p-4 transition-[box-shadow,border-color] duration-150 ${
                    isActive ? "ring-2 ring-[#1D4ED8]/35 border-[#93C5FD]" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h4 className="text-[14.5px] font-semibold text-[#141413]">
                      {item.title}
                    </h4>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[12.5px] text-[#57554E]">{item.area}</span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[12.5px] font-medium text-[#166534]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                        Confirmed
                      </span>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-[#57554E] max-w-[62ch]">
                    {item.detail}
                  </p>
                  {item.spans.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {item.spans.map((sp, i) => (
                        <span
                          key={`${item.id}-sp-${i}`}
                          className="rounded-[8px] border border-[#E7E5DF] bg-[#FAF9F6] px-2.5 py-1 text-[13px] text-[#141413]"
                        >
                          &ldquo;{sp.quote}&rdquo;
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="br-subcard bg-[#FAF9F6] p-4 text-[14px] text-[#57554E]">
            No concrete requirements could be verified verbatim from the original wording yet.
          </div>
        )}
      </section>

      {unclearItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-[#141413]">Unclear wording</h3>
            <span className="rounded-full border border-[#F3D8A6] bg-[#FEF9EC] px-2.5 py-0.5 text-[12.5px] font-medium text-[#92400E] br-nums">
              {unclearItems.length}
            </span>
          </div>

          <div className="space-y-3">
            {unclearItems.map((item) => {
              const resolved = userDecisions[item.id];
              const isActive = activeItemId === item.id;
              return (
                <article
                  key={item.id}
                  id={`review-card-${item.id}`}
                  onMouseEnter={() => onHoverItem(item.id)}
                  onMouseLeave={() => onHoverItem(null)}
                  className={`br-subcard p-4 sm:p-5 transition-[box-shadow,border-color] duration-150 ${
                    resolved ? "border-[#BFDBFE]" : ""
                  } ${isActive ? "ring-2 ring-[#1D4ED8]/35" : ""}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h4 className="text-[14.5px] font-semibold text-[#141413]">
                      {item.title}
                    </h4>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[12.5px] text-[#57554E]">{item.area}</span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12.5px] font-medium ${
                          resolved
                            ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
                            : "border-[#F3D8A6] bg-[#FEF9EC] text-[#92400E]"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            resolved ? "bg-[#1D4ED8]" : "bg-[#D97706]"
                          }`}
                        />
                        {resolved ? "User-Decided" : "Unclear"}
                      </span>
                    </div>
                  </div>

                  <p className="mt-1.5 text-[14px] leading-relaxed text-[#57554E] max-w-[62ch]">
                    {item.why_unclear}
                  </p>

                  {item.downgraded_from_confirmed && (
                    <p className="mt-2 inline-block rounded-[8px] border border-[#F3D8A6] bg-[#FEF9EC] px-2.5 py-1 text-[12.5px] text-[#92400E]">
                      Downgraded by verification gate: source quote could not be matched verbatim.
                    </p>
                  )}

                  {item.spans.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {item.spans.map((sp, i) => (
                        <span
                          key={`${item.id}-sp-${i}`}
                          className="rounded-[8px] border border-[#E7E5DF] bg-[#FAF9F6] px-2.5 py-1 text-[13px] text-[#141413]"
                        >
                          &ldquo;{sp.quote}&rdquo;
                        </span>
                      ))}
                    </div>
                  )}

                  <InlineResolveBox
                    itemId={item.id}
                    placeholder="Clarify this wording or add your decision..."
                    options={item.suggested_options}
                    resolved={resolved}
                    onLock={(decisionText) =>
                      onResolve({
                        id: item.id,
                        targetType: "UNCLEAR",
                        area: item.area,
                        title: item.title,
                        decisionText,
                      })
                    }
                    onUnlock={() => onUnlock(item.id)}
                  />
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold text-[#141413]">Missing decisions</h3>
          <span className="rounded-full border border-[#F5C2C0] bg-[#FEF2F2] px-2.5 py-0.5 text-[12.5px] font-medium text-[#991B1B] br-nums">
            {missingDecisions.length}
          </span>
        </div>

        {missingDecisions.length > 0 ? (
          <div className="space-y-3">
            {missingDecisions.map((item) => {
              const resolved = userDecisions[item.id];
              const isActive = activeItemId === item.id;
              return (
                <article
                  key={item.id}
                  id={`review-card-${item.id}`}
                  onMouseEnter={() => onHoverItem(item.id)}
                  onMouseLeave={() => onHoverItem(null)}
                  className={`br-subcard p-4 sm:p-5 transition-[box-shadow,border-color] duration-150 ${
                    resolved ? "border-[#BFDBFE]" : ""
                  } ${isActive ? "ring-2 ring-[#1D4ED8]/35" : ""}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h4 className="text-[14.5px] font-semibold text-[#141413]">
                      {item.title}
                    </h4>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[12.5px] text-[#57554E]">{item.area}</span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12.5px] font-medium ${
                          resolved
                            ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
                            : "border-[#F5C2C0] bg-[#FEF2F2] text-[#991B1B]"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            resolved ? "bg-[#1D4ED8]" : "bg-[#DC2626]"
                          }`}
                        />
                        {resolved ? "User-Decided" : "Missing"}
                      </span>
                    </div>
                  </div>

                  <p className="mt-1.5 text-[14px] leading-relaxed text-[#57554E] max-w-[62ch]">
                    {item.impact}
                  </p>

                  <InlineResolveBox
                    itemId={item.id}
                    placeholder="Type a decision to lock it as User-Decided..."
                    options={item.suggested_options}
                    resolved={resolved}
                    onLock={(decisionText) =>
                      onResolve({
                        id: item.id,
                        targetType: "MISSING",
                        area: item.area,
                        title: item.title,
                        decisionText,
                      })
                    }
                    onUnlock={() => onUnlock(item.id)}
                  />
                </article>
              );
            })}
          </div>
        ) : (
          <div className="br-subcard bg-[#FAF9F6] p-4 text-[14px] text-[#57554E]">
            No unstated decisions remain for this request.
          </div>
        )}
      </section>
    </div>
  );
}
