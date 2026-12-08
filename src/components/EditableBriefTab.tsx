"use client";

import { useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { DraftBrief } from "@/lib/types";

interface EditableBriefTabProps {
  draftBrief: DraftBrief;
  onUpdateBrief: (patch: Partial<DraftBrief>) => void;
  onReset: () => void;
}

export function EditableBriefTab({
  draftBrief,
  onUpdateBrief,
  onReset,
}: EditableBriefTabProps) {
  const [newBullet, setNewBullet] = useState("");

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
      <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs">
        <span className="font-semibold text-[#0F2132]">
          Editable Project Brief
        </span>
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
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Project Summary
          </label>
          <textarea
            rows={3}
            value={draftBrief.summary}
            onChange={(e) => onUpdateBrief({ summary: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F2132] focus:border-[#0F2132] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Target Users
          </label>
          <input
            type="text"
            value={draftBrief.target_users}
            onChange={(e) => onUpdateBrief({ target_users: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F2132] focus:border-[#0F2132] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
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
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Open Risks &amp; Assumptions Note
          </label>
          <textarea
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
