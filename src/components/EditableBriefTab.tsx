"use client";

import { useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { isToBeConfirmed, TO_BE_CONFIRMED } from "@/lib/resolve";
import type { BriefFieldKey, DraftBrief } from "@/lib/types";

interface EditableBriefTabProps {
  draftBrief: DraftBrief;
  baseBrief?: DraftBrief;
  onUpdateBrief: (nextBrief: DraftBrief) => void;
  onReset: () => void;
}

const STRUCTURED_FIELDS: {
  key: BriefFieldKey;
  label: string;
  placeholder: string;
}[] = [
  {
    key: "target_users",
    label: "Target Users & Audience",
    placeholder: "Who will use the product (To be confirmed if unstated)",
  },
  {
    key: "deliverables_and_pages",
    label: "Pages & Deliverables Scope",
    placeholder: "Exact screens, pages, or outputs agreed (To be confirmed if unstated)",
  },
  {
    key: "core_features",
    label: "Core Features & Behavior",
    placeholder: "Verified functionality and key interactions",
  },
  {
    key: "content_and_responsibilities",
    label: "Content, Assets & Ownership",
    placeholder: "Who supplies copy, branding, images, hosting, and maintenance",
  },
  {
    key: "timeline_deadline",
    label: "Timeline & Deadline",
    placeholder: "Specific launch window or target date",
  },
  {
    key: "constraints_and_exclusions",
    label: "Constraints & Scope Boundaries",
    placeholder: "Platform limits, budget caps, and explicit exclusions",
  },
];

type FieldState = "VERIFIED" | "USER_DECIDED" | "TBC";

function getFieldState(
  currentValue: string,
  baseValue: string | undefined
): FieldState {
  if (isToBeConfirmed(currentValue)) return "TBC";
  if (baseValue !== undefined) {
    if (!isToBeConfirmed(baseValue) && currentValue.trim() === baseValue.trim()) {
      return "VERIFIED";
    }
    return "USER_DECIDED";
  }
  return "VERIFIED";
}

export function EditableBriefTab({
  draftBrief,
  baseBrief,
  onUpdateBrief,
  onReset,
}: EditableBriefTabProps) {
  const [newBullet, setNewBullet] = useState("");

  let verifiedFieldCount = 0;
  let userDecidedFieldCount = 0;
  let tbcCount = 0;

  const fieldStates = STRUCTURED_FIELDS.map((field) => {
    const state = getFieldState(
      draftBrief[field.key],
      baseBrief ? baseBrief[field.key] : undefined
    );
    if (state === "VERIFIED") verifiedFieldCount += 1;
    else if (state === "USER_DECIDED") userDecidedFieldCount += 1;
    else tbcCount += 1;
    return { ...field, state };
  });

  function updateField(key: BriefFieldKey, value: string) {
    onUpdateBrief({
      ...draftBrief,
      [key]: value,
    });
  }

  function updateBullet(index: number, value: string) {
    const next = [...draftBrief.confirmed_scope_bullets];
    next[index] = value;
    onUpdateBrief({
      ...draftBrief,
      confirmed_scope_bullets: next,
    });
  }

  function removeBullet(index: number) {
    onUpdateBrief({
      ...draftBrief,
      confirmed_scope_bullets: draftBrief.confirmed_scope_bullets.filter(
        (_, i) => i !== index
      ),
    });
  }

  function addBullet(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = newBullet.trim();
    if (!cleaned) return;
    onUpdateBrief({
      ...draftBrief,
      confirmed_scope_bullets: [...draftBrief.confirmed_scope_bullets, cleaned],
    });
    setNewBullet("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#141413]">
            Editable draft brief
          </h3>
          <p className="mt-0.5 text-[13px] text-[#57554E]">
            Grounded strictly in verified facts or explicit locks. Unsettled fields stay{" "}
            <span className="font-medium text-[#141413]">{TO_BE_CONFIRMED}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] font-medium br-nums">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[#166534]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
              {verifiedFieldCount} Verified
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[#1E40AF]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8]" />
              {userDecidedFieldCount} User-Decided
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F3D8A6] bg-[#FEF9EC] px-2.5 py-0.5 text-[#92400E]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
              {tbcCount} To be confirmed
            </span>
          </div>

          <button
            type="button"
            onClick={onReset}
            className="br-btn rounded-[8px] border border-[#E7E5DF] bg-[#FAF9F6] px-3 py-1.5 text-[13px] font-medium text-[#141413] hover:bg-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      <div className="br-subcard p-4 sm:p-5 space-y-2">
        <label
          htmlFor="brief-summary"
          className="block text-[14px] font-semibold text-[#141413]"
        >
          Project Summary
        </label>
        <textarea
          id="brief-summary"
          rows={3}
          value={draftBrief.summary}
          onChange={(e) =>
            onUpdateBrief({ ...draftBrief, summary: e.target.value })
          }
          className="w-full resize-y rounded-[10px] border border-[#E7E5DF] bg-[#FAF9F6] px-3.5 py-2.5 text-[14px] leading-relaxed text-[#141413] focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
        />
      </div>

      <div className="grid grid-cols-1 gap-3.5">
        {fieldStates.map((field) => {
          const id = `brief-field-${field.key}`;
          const value = draftBrief[field.key];

          return (
            <div
              key={field.key}
              className={`br-subcard p-4 space-y-2 ${
                field.state === "USER_DECIDED"
                  ? "border-[#BFDBFE]"
                  : field.state === "TBC"
                  ? "border-[#F3D8A6]"
                  : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={id}
                  className="text-[14px] font-semibold text-[#141413]"
                >
                  {field.label}
                </label>

                {field.state === "VERIFIED" && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[12px] font-medium text-[#166534]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                    Verified
                  </span>
                )}
                {field.state === "USER_DECIDED" && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[12px] font-medium text-[#1E40AF]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8]" />
                    User-Decided
                  </span>
                )}
                {field.state === "TBC" && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F3D8A6] bg-[#FEF9EC] px-2.5 py-0.5 text-[12px] font-medium text-[#92400E]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
                    To be confirmed
                  </span>
                )}
              </div>

              <textarea
                id={id}
                rows={2}
                value={value}
                placeholder={field.placeholder}
                onChange={(e) => updateField(field.key, e.target.value)}
                className={`w-full resize-y rounded-[10px] border border-[#E7E5DF] px-3.5 py-2 text-[14px] leading-relaxed focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15 ${
                  field.state === "TBC"
                    ? "bg-[#FEF9EC]/45 text-[#92400E] font-medium"
                    : "bg-[#FAF9F6] text-[#141413]"
                }`}
              />
            </div>
          );
        })}
      </div>

      <div className="br-subcard p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[14px] font-semibold text-[#141413]">
            Confirmed Scope &amp; Locked Decisions
          </span>
          <span className="text-[12.5px] text-[#57554E] br-nums">
            {draftBrief.confirmed_scope_bullets.length} items
          </span>
        </div>

        {draftBrief.confirmed_scope_bullets.length > 0 ? (
          <ul className="space-y-2">
            {draftBrief.confirmed_scope_bullets.map((bullet, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <input
                  type="text"
                  value={bullet}
                  aria-label={`Confirmed scope bullet ${idx + 1}`}
                  onChange={(e) => updateBullet(idx, e.target.value)}
                  className="flex-1 rounded-[10px] border border-[#E7E5DF] bg-[#FAF9F6] px-3.5 py-2 text-[14px] text-[#141413] focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
                />
                <button
                  type="button"
                  onClick={() => removeBullet(idx)}
                  aria-label={`Remove bullet ${idx + 1}`}
                  className="rounded-[10px] p-2.5 text-[#8A877E] hover:bg-[#FAF9F6] hover:text-[#991B1B] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13.5px] text-[#57554E]">
            No confirmed scope bullets yet. Lock choices or add one below.
          </p>
        )}

        <form onSubmit={addBullet} className="flex flex-col sm:flex-row gap-2 pt-1">
          <label htmlFor="new-scope-bullet" className="sr-only">
            New scope item
          </label>
          <input
            id="new-scope-bullet"
            type="text"
            value={newBullet}
            onChange={(e) => setNewBullet(e.target.value)}
            placeholder="Add a confirmed scope point..."
            className="flex-1 rounded-[10px] border border-[#E7E5DF] bg-[#FAF9F6] px-3.5 py-2 text-[14px] text-[#141413] placeholder:text-[#8A877E] focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
          />
          <button
            type="submit"
            disabled={!newBullet.trim()}
            className="br-btn rounded-[10px] border border-[#E7E5DF] bg-[#FAF9F6] px-4 py-2 text-[13px] font-medium text-[#141413] hover:bg-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </form>
      </div>

      <div className="br-subcard p-4 sm:p-5 space-y-2">
        <label
          htmlFor="brief-risks-note"
          className="block text-[14px] font-semibold text-[#141413]"
        >
          Open Risks &amp; Handoff Notes
        </label>
        <textarea
          id="brief-risks-note"
          rows={3}
          value={draftBrief.open_risks_note}
          onChange={(e) =>
            onUpdateBrief({ ...draftBrief, open_risks_note: e.target.value })
          }
          placeholder="Document unresolved risks, dependencies, or client assumptions..."
          className="w-full resize-y rounded-[10px] border border-[#E7E5DF] bg-[#FAF9F6] px-3.5 py-2.5 text-[14px] leading-relaxed text-[#141413] placeholder:text-[#8A877E] focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
        />
      </div>
    </div>
  );
}
