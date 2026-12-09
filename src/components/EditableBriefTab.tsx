"use client";

import { useState } from "react";
import { AlertCircle, Plus, RotateCcw, Trash2 } from "lucide-react";
import { isToBeConfirmed } from "@/lib/resolve";
import { DraftBrief } from "@/lib/types";

interface EditableBriefTabProps {
  draftBrief: DraftBrief;
  baseBrief?: DraftBrief;
  onUpdateBrief: (patch: Partial<DraftBrief>) => void;
  onReset: () => void;
}

type StructuredStringKey =
  | "target_users"
  | "deliverables_and_pages"
  | "core_features"
  | "timeline_deadline"
  | "content_and_responsibilities"
  | "constraints_and_exclusions";

const STRUCTURED_FIELDS: {
  key: StructuredStringKey;
  label: string;
  placeholder: string;
}[] = [
  {
    key: "target_users",
    label: "Target Users",
    placeholder: "Who uses this product (or 'To be confirmed')",
  },
  {
    key: "deliverables_and_pages",
    label: "Deliverables & Pages",
    placeholder: "Exact pages, screens, or artifacts requested (or 'To be confirmed')",
  },
  {
    key: "core_features",
    label: "Core Features",
    placeholder: "Confirmed functional behaviors (or 'To be confirmed')",
  },
  {
    key: "timeline_deadline",
    label: "Timeline / Deadline",
    placeholder: "Concrete launch date or milestone (or 'To be confirmed')",
  },
  {
    key: "content_and_responsibilities",
    label: "Content & Responsibilities",
    placeholder: "Who supplies copy, images, assets, or hosting (or 'To be confirmed')",
  },
  {
    key: "constraints_and_exclusions",
    label: "Constraints & Exclusions",
    placeholder: "Explicit limits, stack, budget, or out-of-scope rules",
  },
];

export function EditableBriefTab({
  draftBrief,
  baseBrief,
  onUpdateBrief,
  onReset,
}: EditableBriefTabProps) {
  const [newBullet, setNewBullet] = useState("");
  const base = baseBrief ?? draftBrief;

  let verifiedFieldCount = 0;
  let userDecidedFieldCount = 0;
  let tbcCount = 0;

  for (const field of STRUCTURED_FIELDS) {
    const curTbc = isToBeConfirmed(draftBrief[field.key]);
    const baseTbc = isToBeConfirmed(base[field.key]);
    if (curTbc) {
      tbcCount += 1;
    } else if (!baseTbc) {
      verifiedFieldCount += 1;
    } else {
      userDecidedFieldCount += 1;
    }
  }

  function updateBullet(idx: number, val: string) {
    const next = [...draftBrief.confirmed_scope_bullets];
    next[idx] = val;
    onUpdateBrief({ confirmed_scope_bullets: next });
  }

  function removeBullet(idx: number) {
    onUpdateBrief({
      confirmed_scope_bullets: draftBrief.confirmed_scope_bullets.filter(
        (_, i) => i !== idx
      ),
    });
  }

  function addBullet(e: React.FormEvent) {
    e.preventDefault();
    if (!newBullet.trim()) return;
    onUpdateBrief({
      confirmed_scope_bullets: [
        ...draftBrief.confirmed_scope_bullets,
        newBullet.trim(),
      ],
    });
    setNewBullet("");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[#0F2132]">
            Editable Project Brief
          </span>
          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
            {verifiedFieldCount} Verified
          </span>
          {userDecidedFieldCount > 0 && (
            <span className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
              {userDecidedFieldCount} User-Decided
            </span>
          )}
          {tbcCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              <AlertCircle className="h-3 w-3" />
              {tbcCount} To be confirmed
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          Reset All Edits
        </button>
      </div>

      <div className="space-y-3">
        <div>
          <label
            htmlFor="brief-summary"
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
          >
            Project Summary
          </label>
          <textarea
            id="brief-summary"
            rows={3}
            value={draftBrief.summary}
            onChange={(e) => onUpdateBrief({ summary: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F2132] focus:border-[#0F2132] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {STRUCTURED_FIELDS.map((field) => {
            const val = draftBrief[field.key] ?? "";
            const isTbc = isToBeConfirmed(val);
            const isUserDecided = !isTbc && isToBeConfirmed(base[field.key]);
            const inputId = `brief-${field.key}`;
            return (
              <div key={field.key}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor={inputId}
                    className="text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                  >
                    {field.label}
                  </label>
                  {isTbc ? (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                      To be confirmed
                    </span>
                  ) : isUserDecided ? (
                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-900">
                      User-Decided
                    </span>
                  ) : (
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                      Verified
                    </span>
                  )}
                </div>
                <textarea
                  id={inputId}
                  rows={2}
                  value={val}
                  placeholder={field.placeholder}
                  onChange={(e) =>
                    onUpdateBrief({ [field.key]: e.target.value })
                  }
                  className={`w-full resize-y rounded-lg border px-3 py-2 text-xs sm:text-sm focus:border-[#0F2132] focus:outline-none ${
                    isTbc
                      ? "border-amber-300 bg-amber-50/40 text-amber-950 font-medium"
                      : isUserDecided
                      ? "border-indigo-300 bg-indigo-50/30 text-indigo-950 font-medium"
                      : "border-slate-200 bg-white text-[#0F2132]"
                  }`}
                />
              </div>
            );
          })}
        </div>

        <div>
          <label
            htmlFor="brief-new-bullet"
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
          >
            Confirmed Scope &amp; Locked Decisions
          </label>
          <div className="space-y-1.5">
            {draftBrief.confirmed_scope_bullets.map((bullet, idx) => {
              const isUserDecided = bullet.startsWith("[User-Decided");
              return (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={bullet}
                    aria-label={`Confirmed scope bullet ${idx + 1}`}
                    onChange={(e) => updateBullet(idx, e.target.value)}
                    className={`flex-1 rounded-lg border px-3 py-1.5 text-xs sm:text-sm focus:border-[#0F2132] focus:outline-none ${
                      isUserDecided
                        ? "border-indigo-200 bg-indigo-50/50 text-indigo-950 font-medium"
                        : "border-slate-200 bg-white text-[#0F2132]"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => removeBullet(idx)}
                    aria-label="Remove scope bullet"
                    className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <form onSubmit={addBullet} className="mt-2 flex gap-2">
            <input
              id="brief-new-bullet"
              type="text"
              value={newBullet}
              onChange={(e) => setNewBullet(e.target.value)}
              placeholder="Add confirmed scope bullet..."
              className="flex-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-[#0F2132] focus:border-[#0F2132] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!newBullet.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F2132] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#19334d] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>
        </div>

        <div>
          <label
            htmlFor="brief-open-risks"
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
          >
            Open Risks &amp; Assumptions Note
          </label>
          <textarea
            id="brief-open-risks"
            rows={2}
            value={draftBrief.open_risks_note}
            onChange={(e) =>
              onUpdateBrief({ open_risks_note: e.target.value })
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-[#0F2132] focus:border-[#0F2132] focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
