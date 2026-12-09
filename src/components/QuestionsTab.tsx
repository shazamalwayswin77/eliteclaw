"use client";

import { useState } from "react";
import { Check, Lock, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { ClientQuestion, QuestionPriority, UserDecision } from "@/lib/types";

interface QuestionsTabProps {
  questions: ClientQuestion[];
  userDecisions: Record<string, UserDecision>;
  onUpdateQuestion: (
    id: string,
    patch: { priority?: QuestionPriority; question?: string; area?: string }
  ) => void;
  onAddQuestion: (priority: QuestionPriority, area: string, question: string) => void;
  onDeleteQuestion: (id: string) => void;
  onResolveLinkedGap: (question: ClientQuestion, decisionText: string) => void;
  onUnlockGap: (gapId: string) => void;
}

const PRIORITY_STYLE: Record<QuestionPriority, string> = {
  P0: "border-[#F5C2C0] bg-[#FEF2F2] text-[#991B1B]",
  P1: "border-[#F3D8A6] bg-[#FEF9EC] text-[#92400E]",
  P2: "border-[#E7E5DF] bg-[#FAF9F6] text-[#57554E]",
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
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [newPriority, setNewPriority] = useState<QuestionPriority>("P1");
  const [newArea, setNewArea] = useState("");
  const [newQuestion, setNewQuestion] = useState("");

  const openCount = questions.filter(
    (q) => !q.linked_gap_id || !userDecisions[q.linked_gap_id]
  ).length;

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = newQuestion.trim();
    if (!cleaned) return;
    onAddQuestion(newPriority, newArea.trim() || "General Scope", cleaned);
    setNewQuestion("");
    setNewArea("");
    setNewPriority("P1");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#141413]">
            Questions to send to client
          </h3>
          <p className="mt-0.5 text-[13px] text-[#57554E]">
            Edit questions before copying, or lock an answer directly if you already know it.
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[12.5px] font-medium br-nums ${
            openCount > 0
              ? "border-[#F3D8A6] bg-[#FEF9EC] text-[#92400E]"
              : "border-[#BBF7D0] bg-[#ECFDF5] text-[#166534]"
          }`}
        >
          {openCount} open to ask
        </span>
      </div>

      {questions.length > 0 ? (
        <ul className="space-y-3">
          {questions.map((q) => {
            const locked = q.linked_gap_id ? userDecisions[q.linked_gap_id] : undefined;
            const draft = answerDrafts[q.id] ?? "";

            return (
              <li
                key={q.id}
                className={`br-subcard p-4 sm:p-5 space-y-3 ${
                  locked ? "border-[#BFDBFE]" : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={q.priority}
                      aria-label={`Priority for question ${q.id}`}
                      onChange={(e) =>
                        onUpdateQuestion(q.id, {
                          priority: e.target.value as QuestionPriority,
                        })
                      }
                      className={`rounded-[8px] border px-2.5 py-1 text-[12.5px] font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 ${
                        PRIORITY_STYLE[q.priority]
                      }`}
                    >
                      <option value="P0">P0 · Blocker</option>
                      <option value="P1">P1 · Important</option>
                      <option value="P2">P2 · Optional</option>
                    </select>
                    <span className="text-[13px] font-medium text-[#57554E]">{q.area}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteQuestion(q.id)}
                    aria-label="Delete client question"
                    className="rounded-[8px] p-1.5 text-[#8A877E] hover:bg-[#FAF9F6] hover:text-[#991B1B] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label htmlFor={`question-text-${q.id}`} className="sr-only">
                    Question wording
                  </label>
                  <textarea
                    id={`question-text-${q.id}`}
                    rows={2}
                    value={q.question}
                    onChange={(e) =>
                      onUpdateQuestion(q.id, { question: e.target.value })
                    }
                    className="w-full resize-y rounded-[10px] border border-[#E7E5DF] bg-[#FAF9F6] px-3.5 py-2.5 text-[14.5px] font-medium leading-relaxed text-[#141413] focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
                  />
                </div>

                {q.why_it_matters && (
                  <p className="text-[13.5px] leading-relaxed text-[#57554E]">
                    <span className="font-medium text-[#141413]">Why it matters: </span>
                    {q.why_it_matters}
                  </p>
                )}

                {q.linked_gap_id && (
                  locked ? (
                    <div className="rounded-[10px] border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-3 flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 flex-1 min-w-0">
                        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1E40AF]">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          Answered &amp; Locked (User-Decided)
                        </span>
                        <p className="text-[14px] text-[#141413] break-words">
                          {locked.decisionText}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onUnlockGap(q.linked_gap_id!)}
                        className="br-btn rounded-[8px] border border-[#BFDBFE] bg-white px-3 py-1.5 text-[13px] font-medium text-[#1E40AF] hover:bg-[#DBEAFE]/50 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reopen
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const cleaned = draft.trim();
                        if (!cleaned) return;
                        onResolveLinkedGap(q, cleaned);
                        setAnswerDrafts((prev) => ({ ...prev, [q.id]: "" }));
                      }}
                      className="pt-2 border-t border-[#ECEAE4] flex flex-col sm:flex-row gap-2"
                    >
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) =>
                          setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Know the answer already? Type to lock..."
                        aria-label="Lock answer for linked decision"
                        className="flex-1 rounded-[10px] border border-[#E7E5DF] bg-[#FAF9F6] px-3.5 py-2 text-[14px] text-[#141413] placeholder:text-[#8A877E] focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
                      />
                      <button
                        type="submit"
                        disabled={!draft.trim()}
                        className="br-btn rounded-[10px] bg-[#141413] px-4 py-2 text-[13px] font-medium text-[#F7F6F2] hover:bg-[#262624] inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Lock Answer
                      </button>
                    </form>
                  )
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="br-subcard bg-[#FAF9F6] p-4 text-[14px] text-[#57554E]">
          No open client questions. Add one below if needed.
        </div>
      )}

      <form onSubmit={handleAdd} className="br-subcard bg-[#FAF9F6] p-4 space-y-3">
        <p className="text-[14px] font-semibold text-[#141413]">Add Client Question</p>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label htmlFor="new-q-priority" className="block text-[12.5px] font-medium text-[#57554E] mb-1">
              Priority
            </label>
            <select
              id="new-q-priority"
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as QuestionPriority)}
              className="w-full rounded-[10px] border border-[#E7E5DF] bg-white px-3 py-2 text-[14px] text-[#141413] focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="P0">P0 · Blocker</option>
              <option value="P1">P1 · Important</option>
              <option value="P2">P2 · Optional</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="new-q-area" className="block text-[12.5px] font-medium text-[#57554E] mb-1">
              Area (optional)
            </label>
            <input
              id="new-q-area"
              type="text"
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              placeholder="e.g., Content & Copy, Hosting, Design"
              className="w-full rounded-[10px] border border-[#E7E5DF] bg-white px-3.5 py-2 text-[14px] text-[#141413] placeholder:text-[#8A877E] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="new-q-text" className="block text-[12.5px] font-medium text-[#57554E] mb-1">
            Question
          </label>
          <textarea
            id="new-q-text"
            rows={2}
            value={newQuestion}
            onChange={(e) => setNewQuestion(e.target.value)}
            placeholder="Write a concise question to send to the client..."
            className="w-full resize-y rounded-[10px] border border-[#E7E5DF] bg-white px-3.5 py-2 text-[14px] text-[#141413] placeholder:text-[#8A877E] focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!newQuestion.trim()}
            className="br-btn rounded-[10px] bg-[#141413] px-4 py-2 text-[13px] font-medium text-[#F7F6F2] hover:bg-[#262624] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            Add Client Question
          </button>
        </div>
      </form>
    </div>
  );
}
