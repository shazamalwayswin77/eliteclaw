"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  FileCode2,
  FileText,
  MessageSquare,
} from "lucide-react";
import {
  formatClientMessage,
  formatDevSpecMarkdown,
  formatFullBriefMarkdown,
} from "@/lib/exporters";
import {
  applyResolution,
  computeLiveCoverage,
  createInitialWorkspaceState,
  unlockResolution,
} from "@/lib/resolve";
import type {
  AnalyzeResponse,
  ClientQuestion,
  QuestionPriority,
  WorkspaceState,
} from "@/lib/types";
import { BrandIdentity, GitHubRepoLink } from "./BrandMark";
import { DeliverablesTab } from "./DeliverablesTab";
import { EditableBriefTab } from "./EditableBriefTab";
import { EvidenceSourcePane } from "./EvidenceSourcePane";
import { QuestionsTab } from "./QuestionsTab";
import { ReviewConflictsTab } from "./ReviewConflictsTab";

interface ReviewWorkspaceProps {
  initialResult: AnalyzeResponse;
  onStartNew: () => void;
}

type WorkspaceTab = "review" | "deliverables" | "questions" | "brief";
type CopyKind = "client" | "brief" | "spec";

export function ReviewWorkspace({ initialResult, onStartNew }: ReviewWorkspaceProps) {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    createInitialWorkspaceState(initialResult)
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("review");
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [copiedKind, setCopiedKind] = useState<CopyKind | null>(null);

  useEffect(() => {
    setWorkspace(createInitialWorkspaceState(initialResult));
    setActiveTab("review");
    setActiveItemId(null);
    setCopiedKind(null);
  }, [initialResult]);

  const { decisionAreas, coverage, resolvedCount } = computeLiveCoverage(
    workspace.baseResult,
    workspace.userDecisions
  );

  const openQuestionsCount = workspace.questions.filter(
    (q) => !q.linked_gap_id || !workspace.userDecisions[q.linked_gap_id]
  ).length;

  function switchTab(tab: WorkspaceTab) {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSelectSpanItem(itemId: string) {
    setActiveTab("review");
    setActiveItemId(itemId);
    setTimeout(() => {
      const el = document.getElementById(`review-card-${itemId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 60);
  }

  function handleResolve(params: {
    id: string;
    targetType: "UNCLEAR" | "MISSING" | "CONFLICT";
    area: string;
    title: string;
    decisionText: string;
  }) {
    setWorkspace((prev) => applyResolution(prev, params));
  }

  function handleUnlock(id: string) {
    setWorkspace((prev) => unlockResolution(prev, id));
  }

  function handleResolveLinkedGap(question: ClientQuestion, decisionText: string) {
    const gapId = question.linked_gap_id;
    if (!gapId) return;

    const { baseResult } = workspace;
    let targetType: "UNCLEAR" | "MISSING" | "CONFLICT" = "MISSING";
    let title = question.question;

    const conflict = baseResult.conflicts.find((c) => c.id === gapId);
    const unclear = baseResult.unclear_items.find((u) => u.id === gapId);
    const missing = baseResult.missing_decisions.find((m) => m.id === gapId);

    if (conflict) {
      targetType = "CONFLICT";
      title = conflict.summary;
    } else if (unclear) {
      targetType = "UNCLEAR";
      title = unclear.title;
    } else if (missing) {
      targetType = "MISSING";
      title = missing.title;
    }

    setWorkspace((prev) =>
      applyResolution(prev, {
        id: gapId,
        targetType,
        area: question.area,
        title,
        decisionText,
      })
    );
  }

  async function handleCopy(kind: CopyKind) {
    const text =
      kind === "client"
        ? formatClientMessage(workspace)
        : kind === "brief"
        ? formatFullBriefMarkdown(workspace)
        : formatDevSpecMarkdown(workspace);

    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }

    setCopiedKind(kind);
    setTimeout(() => {
      setCopiedKind((curr) => (curr === kind ? null : curr));
    }, 2000);
  }

  function handleReset() {
    setWorkspace(createInitialWorkspaceState(initialResult));
    setActiveItemId(null);
  }

  return (
    <div className="min-h-screen bg-[#F7F6F2] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#E7E5DF] bg-white/95 backdrop-blur-sm">
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6 lg:px-8 min-h-14 py-2 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <BrandIdentity compact />

            <span className="hidden sm:inline-block h-4 w-px bg-[#E7E5DF]" />

            <button
              type="button"
              onClick={onStartNew}
              className="br-btn rounded-[8px] border border-[#E7E5DF] bg-[#FAF9F6] px-2.5 py-1 text-[13px] font-medium text-[#141413] hover:bg-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              New Request
            </button>

            <div className="hidden 2xl:flex items-center gap-2 text-[13px] text-[#57554E] br-nums">
              <span>
                {coverage.covered_areas}/{coverage.total_areas} areas covered
              </span>
              <span className="text-[#D6D3CB]">·</span>
              <span
                className={
                  coverage.open_blockers === 0 ? "text-[#166534] font-medium" : ""
                }
              >
                {coverage.open_blockers} open blockers
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <GitHubRepoLink compact />
            <button
              type="button"
              title="Copy Client Message"
              onClick={() => handleCopy("client")}
              className="br-btn rounded-[9px] border border-[#E7E5DF] bg-[#FAF9F6] px-3 py-1.5 text-[13px] font-medium text-[#141413] hover:bg-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKind === "client" ? (
                <Check className="w-3.5 h-3.5 text-[#16A34A]" />
              ) : (
                <MessageSquare className="w-3.5 h-3.5 text-[#57554E]" />
              )}
              <span>{copiedKind === "client" ? "Copied!" : "Client Msg"}</span>
            </button>

            <button
              type="button"
              title="Copy Full Brief"
              onClick={() => handleCopy("brief")}
              className="br-btn rounded-[9px] border border-[#E7E5DF] bg-[#FAF9F6] px-3 py-1.5 text-[13px] font-medium text-[#141413] hover:bg-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKind === "brief" ? (
                <Check className="w-3.5 h-3.5 text-[#16A34A]" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-[#57554E]" />
              )}
              <span>{copiedKind === "brief" ? "Copied!" : "Full Brief"}</span>
            </button>

            <button
              type="button"
              title="Copy Engineering SPEC.md"
              onClick={() => handleCopy("spec")}
              className="br-btn rounded-[9px] bg-[#141413] px-3.5 py-1.5 text-[13px] font-medium text-[#F7F6F2] hover:bg-[#262624] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKind === "spec" ? (
                <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
              ) : (
                <FileCode2 className="w-3.5 h-3.5" />
              )}
              <span>{copiedKind === "spec" ? "Copied SPEC.md!" : "Copy SPEC.md"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1260px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-20 self-start">
            <EvidenceSourcePane
              segments={workspace.baseResult.highlight_segments}
              decisionAreas={decisionAreas}
              coverage={coverage}
              resolvedCount={resolvedCount}
              verificationLog={workspace.baseResult.verification_log}
              activeItemId={activeItemId}
              onHoverItem={setActiveItemId}
              onSelectItem={handleSelectSpanItem}
            />
          </div>

          <div className="lg:col-span-7 br-card">
            <div
              role="tablist"
              aria-label="Workspace views"
              className="lg:sticky lg:top-14 z-20 rounded-t-[16px] border-b border-[#E7E5DF] bg-[#FAF9F6] px-3 sm:px-4 pt-3 flex items-center gap-1 overflow-x-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "review"}
                onClick={() => switchTab("review")}
                className={`px-3.5 py-2.5 text-[13.5px] rounded-t-[10px] border transition-colors inline-flex items-center gap-2 shrink-0 cursor-pointer ${
                  activeTab === "review"
                    ? "bg-white border-[#E7E5DF] border-b-white -mb-px font-semibold text-[#141413]"
                    : "border-transparent text-[#57554E] hover:text-[#141413]"
                }`}
              >
                <span>Review &amp; Conflicts</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[12px] font-medium br-nums ${
                    coverage.open_blockers > 0
                      ? "bg-[#FEF9EC] text-[#92400E] border border-[#F3D8A6]"
                      : "bg-[#ECFDF5] text-[#166534] border border-[#BBF7D0]"
                  }`}
                >
                  {coverage.open_blockers}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "deliverables"}
                onClick={() => switchTab("deliverables")}
                className={`px-3.5 py-2.5 text-[13.5px] rounded-t-[10px] border transition-colors inline-flex items-center gap-2 shrink-0 cursor-pointer ${
                  activeTab === "deliverables"
                    ? "bg-white border-[#E7E5DF] border-b-white -mb-px font-semibold text-[#141413]"
                    : "border-transparent text-[#57554E] hover:text-[#141413]"
                }`}
              >
                <span>Deliverables</span>
                <span className="rounded-full border border-[#E7E5DF] bg-white px-2 py-0.5 text-[12px] font-medium text-[#57554E] br-nums">
                  {workspace.deliverables.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "questions"}
                onClick={() => switchTab("questions")}
                className={`px-3.5 py-2.5 text-[13.5px] rounded-t-[10px] border transition-colors inline-flex items-center gap-2 shrink-0 cursor-pointer ${
                  activeTab === "questions"
                    ? "bg-white border-[#E7E5DF] border-b-white -mb-px font-semibold text-[#141413]"
                    : "border-transparent text-[#57554E] hover:text-[#141413]"
                }`}
              >
                <span>Client Questions</span>
                <span className="rounded-full border border-[#E7E5DF] bg-white px-2 py-0.5 text-[12px] font-medium text-[#57554E] br-nums">
                  {openQuestionsCount}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "brief"}
                onClick={() => switchTab("brief")}
                className={`px-3.5 py-2.5 text-[13.5px] rounded-t-[10px] border transition-colors inline-flex items-center gap-2 shrink-0 cursor-pointer ${
                  activeTab === "brief"
                    ? "bg-white border-[#E7E5DF] border-b-white -mb-px font-semibold text-[#141413]"
                    : "border-transparent text-[#57554E] hover:text-[#141413]"
                }`}
              >
                <span>Editable Brief</span>
              </button>
            </div>

            <div className="p-5 sm:p-6 bg-white">
              {activeTab === "review" && (
                <>
                  <ReviewConflictsTab
                    confirmedItems={workspace.baseResult.confirmed_items}
                    unclearItems={workspace.baseResult.unclear_items}
                    missingDecisions={workspace.baseResult.missing_decisions}
                    conflicts={workspace.baseResult.conflicts}
                    userDecisions={workspace.userDecisions}
                    activeItemId={activeItemId}
                    onHoverItem={setActiveItemId}
                    onResolve={handleResolve}
                    onUnlock={handleUnlock}
                  />

                  {coverage.open_blockers === 0 && (
                    <div className="mt-6 br-subcard border-[#BBF7D0] bg-[#ECFDF5]/65 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-[14.5px] font-semibold text-[#141413]">
                          All open decisions resolved
                        </p>
                        <p className="mt-0.5 text-[13.5px] text-[#57554E]">
                          Linked deliverables are unblocked and draft brief fields have updated
                          from &ldquo;To be confirmed&rdquo;.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab("deliverables");
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="br-btn rounded-[9px] border border-[#E7E5DF] bg-white px-3.5 py-2 text-[13px] font-medium text-[#141413] hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>View Deliverables</span>
                          <ArrowRight className="w-3.5 h-3.5 br-arrow" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab("brief");
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="br-btn rounded-[9px] bg-[#141413] px-3.5 py-2 text-[13px] font-medium text-[#F7F6F2] hover:bg-[#262624] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>Open Editable Brief</span>
                          <ArrowRight className="w-3.5 h-3.5 br-arrow" />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {activeTab === "deliverables" && (
                <DeliverablesTab
                  deliverables={workspace.deliverables}
                  checkedMap={workspace.deliverablesChecked}
                  onToggleChecked={(id) =>
                    setWorkspace((prev) => ({
                      ...prev,
                      deliverablesChecked: {
                        ...prev.deliverablesChecked,
                        [id]: !prev.deliverablesChecked[id],
                      },
                    }))
                  }
                  onUpdateDeliverable={(id, patch) =>
                    setWorkspace((prev) => ({
                      ...prev,
                      deliverables: prev.deliverables.map((d) =>
                        d.id === id ? { ...d, ...patch } : d
                      ),
                    }))
                  }
                  onAddDeliverable={(title, description) =>
                    setWorkspace((prev) => {
                      const newId = `deliv-custom-${Date.now()}`;
                      return {
                        ...prev,
                        deliverables: [
                          ...prev.deliverables,
                          {
                            id: newId,
                            title,
                            description,
                            status: "USER_DECIDED",
                            blocked_by_id: null,
                            blocked_by_label: null,
                            unblocked_by_decision: "Added manually during review",
                          },
                        ],
                        deliverablesChecked: {
                          ...prev.deliverablesChecked,
                          [newId]: false,
                        },
                      };
                    })
                  }
                  onDeleteDeliverable={(id) =>
                    setWorkspace((prev) => {
                      const nextChecked = { ...prev.deliverablesChecked };
                      delete nextChecked[id];
                      return {
                        ...prev,
                        deliverables: prev.deliverables.filter((d) => d.id !== id),
                        deliverablesChecked: nextChecked,
                      };
                    })
                  }
                />
              )}

              {activeTab === "questions" && (
                <QuestionsTab
                  questions={workspace.questions}
                  userDecisions={workspace.userDecisions}
                  onUpdateQuestion={(id, patch) =>
                    setWorkspace((prev) => ({
                      ...prev,
                      questions: prev.questions.map((q) =>
                        q.id === id ? { ...q, ...patch } : q
                      ),
                    }))
                  }
                  onAddQuestion={(priority: QuestionPriority, area: string, question: string) =>
                    setWorkspace((prev) => ({
                      ...prev,
                      questions: [
                        ...prev.questions,
                        {
                          id: `q-custom-${Date.now()}`,
                          priority,
                          area,
                          question,
                          why_it_matters: "Added during review.",
                          linked_gap_id: null,
                        },
                      ],
                    }))
                  }
                  onDeleteQuestion={(id) =>
                    setWorkspace((prev) => ({
                      ...prev,
                      questions: prev.questions.filter((q) => q.id !== id),
                    }))
                  }
                  onResolveLinkedGap={handleResolveLinkedGap}
                  onUnlockGap={handleUnlock}
                />
              )}

              {activeTab === "brief" && (
                <EditableBriefTab
                  draftBrief={workspace.draftBrief}
                  baseBrief={workspace.baseResult.draft_brief}
                  onUpdateBrief={(nextBrief) =>
                    setWorkspace((prev) => ({
                      ...prev,
                      draftBrief: nextBrief,
                    }))
                  }
                  onReset={handleReset}
                />
              )}
            </div>

            <div className="rounded-b-[16px] border-t border-[#ECEAE4] bg-[#FAF9F6] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-[#57554E]">
                All edits and <span className="font-medium text-[#1E40AF]">User-Decided</span> locks
                sync across copy exports immediately.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy("client")}
                  className="br-btn rounded-[8px] border border-[#E7E5DF] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#141413] hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#57554E]" />
                  {copiedKind === "client" ? "Copied!" : "Client Message"}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy("brief")}
                  className="br-btn rounded-[8px] border border-[#E7E5DF] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#141413] hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#57554E]" />
                  {copiedKind === "brief" ? "Copied!" : "Full Brief"}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy("spec")}
                  className="br-btn rounded-[8px] border border-[#E7E5DF] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#141413] hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#57554E]" />
                  {copiedKind === "spec" ? "Copied!" : "SPEC.md"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
