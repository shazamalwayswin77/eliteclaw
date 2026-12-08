"use client";

import { useState } from "react";
import { Lock, Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  ClientQuestion,
  QuestionPriority,
  UserDecision,
} from "@/lib/types";

interface QuestionsTabProps {
  questions: ClientQuestion[];
  userDecisions: Record<string, UserDecision>;
  onUpdateQuestion: (id: string, patch: Partial<ClientQuestion>) => void;
  onAddQuestion: (priority: QuestionPriority, question: string) => void;
  onDeleteQuestion: (id: string) => void;
  onResolveLinkedGap: (params: {
    id: string;
    targetType: "UNCLEAR" | "MISSING" | "CONFLICT";
    area: string;
    title: string;
    decisionText: string;
  }) => void;
  onUnlockGap: (id: string) => void;
}

const PRIORITY_STYLE: Record<QuestionPriority, string> = {
  P0: "bg-red-600 text-white",
  P1: "bg-amber-600 text-white",
  P2: "bg-slate-600 text-white",
};

const PRIORITY_LABEL: Record<QuestionPriority, string> = {
  P0: "P0 · Blocker",
  P1: "P1 · Scope",
  P2: "P2 · Edge Case",
};

export function QuestionsTab({
  questions,
  userDecisions,
  onUpdateQuestion,
  onAddQuestion,
  onDeleteQuestion,
  onResolveLinkedGap,
  onUnlockGap,
}: QuestionsTabProps) {
  const [newPriority, setNewPriority] = useState<QuestionPriority>("P0");
  const [newText, setNewText] = useState("");
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newText.trim()) return;
    onAddQuestion(newPriority, newText.trim());
    setNewText("");
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
        <span className="font-semibold text-[#0F2132]">
          Prioritized Questions ({questions.length})
        </span>
        <span className="text-slate-500">
          Edit inline or lock an answer directly below
        </span>
      </div>

      <div className="space-y-2">
        {questions.map((q) => {
          const linkedDecision = q.linked_gap_id
            ? userDecisions[q.linked_gap_id]
            : undefined;
          const draftAnswer = answerDrafts[q.id] ?? "";

          return (
            <div
              key={q.id}
              className={`rounded-xl border p-3 ${
                linkedDecision
                  ? "border-indigo-200 bg-indigo-50/25"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={q.priority}
                    onChange={(e) =>
                      onUpdateQuestion(q.id, {
                        priority: e.target.value as QuestionPriority,
                      })
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                      PRIORITY_STYLE[q.priority]
                    }`}
                  >
                    <option value="P0" className="bg-white text-[#0F2132]">
                      {PRIORITY_LABEL.P0}
                    </option>
                    <option value="P1" className="bg-white text-[#0F2132]">
                      {PRIORITY_LABEL.P1}
                    </option>
                    <option value="P2" className="bg-white text-[#0F2132]">
                      {PRIORITY_LABEL.P2}
                    </option>
                  </select>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {q.area}
                  </span>
                  {linkedDecision && (
                    <span className="inline-flex items-center gap-1 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                      <Lock className="h-2.5 w-2.5" />
                      User-Decided
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteQuestion(q.id)}
                  aria-label="Delete question"
                  className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <textarea
                rows={2}
                value={q.question}
                onChange={(e) =>
                  onUpdateQuestion(q.id, { question: e.target.value })
                }
                className="mt-1.5 w-full resize-none rounded border border-transparent bg-transparent px-1 -mx-1 text-sm font-medium text-[#0F2132] focus:border-slate-200 focus:bg-slate-50 focus:outline-none"
              />
              <p className="text-xs text-slate-500 mt-0.5">{q.why_it_matters}</p>

              {q.linked_gap_id && (
                linkedDecision ? (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1.5 text-xs">
                    <span className="text-indigo-950 font-medium">
                      Locked answer: {linkedDecision.decisionText}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUnlockGap(q.linked_gap_id!)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:underline shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reopen
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!draftAnswer.trim() || !q.linked_gap_id) return;
                      onResolveLinkedGap({
                        id: q.linked_gap_id,
                        targetType: "MISSING",
                        area: q.area,
                        title: q.question,
                        decisionText: draftAnswer.trim(),
                      });
                    }}
                    className="mt-2 flex flex-col sm:flex-row gap-1.5"
                  >
                    <input
                      type="text"
                      value={draftAnswer}
                      onChange={(e) =>
                        setAnswerDrafts((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder="Have an answer? Lock it to unblock deliverables..."
                      className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-[#0F2132] focus:border-[#0F2132] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!draftAnswer.trim()}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#0F2132] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#19334d] disabled:opacity-40 shrink-0 cursor-pointer"
                    >
                      <Lock className="h-3 w-3" />
                      Lock Answer
                    </button>
                  </form>
                )
              )}
            </div>
          );
        })}
      </div>

      {/* Add Question */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 space-y-2"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Add Client Question
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as QuestionPriority)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F2132]"
          >
            <option value="P0">P0 · Blocker</option>
            <option value="P1">P1 · Scope</option>
            <option value="P2">P2 · Edge Case</option>
          </select>
          <input
            type="text"
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="Write a specific question..."
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-[#0F2132] focus:border-[#0F2132] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newText.trim()}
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
