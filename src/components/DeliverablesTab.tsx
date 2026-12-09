"use client";

import { useState } from "react";
import { Check, Lock, Plus, Trash2 } from "lucide-react";
import { DeliverableItem } from "@/lib/types";

interface DeliverablesTabProps {
  deliverables: DeliverableItem[];
  checkedMap: Record<string, boolean>;
  onToggleChecked: (id: string) => void;
  onUpdateDeliverable: (id: string, patch: Partial<DeliverableItem>) => void;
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

  const verifiedCount = deliverables.filter(
    (d) => d.status === "CONFIRMED_SCOPE"
  ).length;
  const userDecidedCount = deliverables.filter(
    (d) => d.status === "USER_DECIDED"
  ).length;
  const blockedCount = deliverables.length - verifiedCount - userDecidedCount;

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddDeliverable(
      newTitle.trim(),
      newDesc.trim() || "Added during brief review."
    );
    setNewTitle("");
    setNewDesc("");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs">
        <span className="font-semibold text-[#0F2132]">
          {deliverables.length} Deliverables Listed
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
            {verifiedCount} Verified Scope
          </span>
          {userDecidedCount > 0 && (
            <span className="rounded bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
              {userDecidedCount} User-Decided
            </span>
          )}
          <span className="rounded bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-medium text-red-800">
            {blockedCount} Blocked
          </span>
        </div>
      </div>

      <div className="space-y-2.5">
        {deliverables.map((item) => {
          const isChecked = Boolean(checkedMap[item.id]);
          const isBlocked = item.status === "BLOCKED";
          const isUserDecided =
            item.status === "USER_DECIDED" || Boolean(item.unblocked_by_decision);

          return (
            <div
              key={item.id}
              className={`rounded-xl border p-3.5 transition-colors ${
                isBlocked
                  ? "border-red-200 bg-red-50/30"
                  : isUserDecided
                  ? "border-indigo-200 bg-indigo-50/25"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => onToggleChecked(item.id)}
                  aria-label={`Toggle ${item.title}`}
                  className={`mt-0.5 h-5 w-5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    isChecked
                      ? "bg-[#0F2132] border-[#0F2132] text-white"
                      : "border-slate-300 bg-white hover:border-[#0F2132]"
                  }`}
                >
                  {isChecked && <Check className="h-3.5 w-3.5" />}
                </button>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {isBlocked ? (
                      <span className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                        Blocked — Needs {item.blocked_by_label || "Client Decision"}
                      </span>
                    ) : isUserDecided ? (
                      <span className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                        <Lock className="h-2.5 w-2.5" />
                        User-Decided · Unblocked
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                        Verified Scope
                      </span>
                    )}
                  </div>

                  <input
                    type="text"
                    value={item.title}
                    aria-label={`Deliverable title: ${item.title}`}
                    onChange={(e) =>
                      onUpdateDeliverable(item.id, { title: e.target.value })
                    }
                    className={`w-full bg-transparent text-sm font-semibold text-[#0F2132] focus:outline-none focus:bg-slate-50 rounded px-1 -mx-1 ${
                      isChecked ? "line-through opacity-60" : ""
                    }`}
                  />
                  <input
                    type="text"
                    value={item.description}
                    aria-label={`Deliverable description: ${item.title}`}
                    onChange={(e) =>
                      onUpdateDeliverable(item.id, { description: e.target.value })
                    }
                    className="w-full bg-transparent text-xs text-slate-600 focus:outline-none focus:bg-slate-50 rounded px-1 -mx-1"
                  />
                  {item.unblocked_by_decision && (
                    <p className="text-[11px] text-indigo-800">
                      Decision locked: {item.unblocked_by_decision}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteDeliverable(item.id)}
                  aria-label={`Remove ${item.title}`}
                  className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Custom Deliverable */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 space-y-2"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Add Deliverable
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newTitle}
            aria-label="New deliverable title"
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Deliverable title..."
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-[#0F2132] focus:border-[#0F2132] focus:outline-none"
          />
          <input
            type="text"
            value={newDesc}
            aria-label="New deliverable scope detail"
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Short scope detail (optional)"
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-[#0F2132] focus:border-[#0F2132] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#0F2132] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#19334d] disabled:opacity-40 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
      </form>
    </div>
  );
}
