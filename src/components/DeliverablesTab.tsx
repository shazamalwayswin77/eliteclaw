"use client";

import { useState } from "react";
import { Check, Lock, Plus, Trash2 } from "lucide-react";
import type { DeliverableItem } from "@/lib/types";

interface DeliverablesTabProps {
  deliverables: DeliverableItem[];
  checkedMap: Record<string, boolean>;
  onToggleChecked: (id: string) => void;
  onUpdateDeliverable: (
    id: string,
    patch: { title?: string; description?: string }
  ) => void;
  onAddDeliverable: (title: string, description: string) => void;
  onDeleteDeliverable: (id: string) => void;
}

export function DeliverablesTab({
  deliverables,
  checkedMap,
  onToggleChecked,
  onUpdateDeliverable,
  onAddDeliverable,
  onDeleteDeliverable,
}: DeliverablesTabProps) {
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");

  const verifiedCount = deliverables.filter((d) => d.status === "CONFIRMED_SCOPE").length;
  const userDecidedCount = deliverables.filter((d) => d.status === "USER_DECIDED").length;
  const blockedCount = deliverables.filter((d) => d.status === "BLOCKED").length;

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    onAddDeliverable(title, newDesc.trim());
    setNewTitle("");
    setNewDesc("");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#141413]">
            Deliverables checklist
          </h3>
          <p className="mt-0.5 text-[13px] text-[#57554E]">
            Blocked items unlock automatically when you lock the linked gap or question.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-medium br-nums">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[#166534]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
            {verifiedCount} Confirmed
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[#1E40AF]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8]" />
            {userDecidedCount} User-Decided
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F3D8A6] bg-[#FEF9EC] px-2.5 py-0.5 text-[#92400E]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
            {blockedCount} Blocked
          </span>
        </div>
      </div>

      {deliverables.length > 0 ? (
        <ul className="space-y-3">
          {deliverables.map((item) => {
            const isChecked = Boolean(checkedMap[item.id]);
            const isBlocked = item.status === "BLOCKED";
            const isUserDecided = item.status === "USER_DECIDED";

            return (
              <li
                key={item.id}
                className={`br-subcard p-4 transition-colors ${
                  isBlocked ? "border-[#F3D8A6]" : isUserDecided ? "border-[#BFDBFE]" : ""
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    aria-label={`Mark "${item.title}" complete`}
                    onClick={() => onToggleChecked(item.id)}
                    className={`mt-1 w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${
                      isChecked
                        ? "border-[#141413] bg-[#141413] text-[#F7F6F2]"
                        : "border-[#CFCBC2] bg-[#FAF9F6] hover:border-[#141413]"
                    }`}
                  >
                    {isChecked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </button>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={item.title}
                        aria-label={`Deliverable title: ${item.title}`}
                        onChange={(e) =>
                          onUpdateDeliverable(item.id, { title: e.target.value })
                        }
                        className={`flex-1 min-w-[200px] rounded-[8px] border border-transparent bg-transparent px-2 py-1 -ml-2 text-[14.5px] font-semibold focus:border-[#E7E5DF] focus:bg-[#FAF9F6] focus:outline-none ${
                          isChecked ? "line-through text-[#8A877E]" : "text-[#141413]"
                        }`}
                      />

                      <div className="flex items-center gap-2 shrink-0">
                        {item.status === "CONFIRMED_SCOPE" && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[12px] font-medium text-[#166534]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                            Confirmed Scope
                          </span>
                        )}
                        {item.status === "USER_DECIDED" && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[12px] font-medium text-[#1E40AF]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8]" />
                            User-Decided
                          </span>
                        )}
                        {item.status === "BLOCKED" && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F3D8A6] bg-[#FEF9EC] px-2.5 py-0.5 text-[12px] font-medium text-[#92400E]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
                            Blocked — Needs {item.blocked_by_label || "decision"}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onDeleteDeliverable(item.id)}
                          aria-label={`Delete deliverable ${item.title}`}
                          className="rounded-[8px] p-1.5 text-[#8A877E] hover:bg-[#FAF9F6] hover:text-[#991B1B] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={item.description}
                      aria-label={`Deliverable description for ${item.title}`}
                      placeholder="Add scope details or acceptance criteria..."
                      onChange={(e) =>
                        onUpdateDeliverable(item.id, { description: e.target.value })
                      }
                      className="w-full resize-y rounded-[8px] border border-transparent bg-transparent px-2 py-1 -ml-2 text-[13.5px] leading-relaxed text-[#57554E] placeholder:text-[#8A877E] focus:border-[#E7E5DF] focus:bg-[#FAF9F6] focus:outline-none"
                    />

                    {isUserDecided && item.unblocked_by_decision && (
                      <div className="rounded-[8px] border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-[12.5px] text-[#1E40AF] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Unblocked by decision: &ldquo;{item.unblocked_by_decision}&rdquo;</span>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="br-subcard bg-[#FAF9F6] p-4 text-[14px] text-[#57554E]">
          No deliverables yet. Add a scope item below.
        </div>
      )}

      <form onSubmit={handleAdd} className="br-subcard bg-[#FAF9F6] p-4 space-y-3">
        <p className="text-[14px] font-semibold text-[#141413]">Add Deliverable</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="new-deliv-title" className="sr-only">
              Deliverable title
            </label>
            <input
              id="new-deliv-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Deliverable title (e.g., Responsive landing page)"
              className="w-full rounded-[10px] border border-[#E7E5DF] bg-white px-3.5 py-2 text-[14px] text-[#141413] placeholder:text-[#8A877E] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
            />
          </div>
          <div>
            <label htmlFor="new-deliv-desc" className="sr-only">
              Deliverable description
            </label>
            <input
              id="new-deliv-desc"
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Notes or definition of done (optional)"
              className="w-full rounded-[10px] border border-[#E7E5DF] bg-white px-3.5 py-2 text-[14px] text-[#141413] placeholder:text-[#8A877E] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="br-btn rounded-[10px] bg-[#141413] px-4 py-2 text-[13px] font-medium text-[#F7F6F2] hover:bg-[#262624] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            Add Deliverable
          </button>
        </div>
      </form>
    </div>
  );
}
