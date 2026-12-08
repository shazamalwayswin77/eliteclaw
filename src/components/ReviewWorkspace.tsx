"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Code2,
  Copy,
  FileText,
  Mail,
  RotateCcw,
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
import {
  AnalyzeResponse,
  ClientQuestion,
  DeliverableItem,
  DraftBrief,
  QuestionPriority,
  WorkspaceState,
} from "@/lib/types";
import { DeliverablesTab } from "./DeliverablesTab";
import { EditableBriefTab } from "./EditableBriefTab";
import { EvidenceSourcePane } from "./EvidenceSourcePane";
import { QuestionsTab } from "./QuestionsTab";
import { ReviewConflictsTab } from "./ReviewConflictsTab";

type ActiveTab = "review" | "deliverables" | "questions" | "brief";

interface ReviewWorkspaceProps {
  initialResult: AnalyzeResponse;
  onStartNew: () => void;
}

export function ReviewWorkspace({
  initialResult,
  onStartNew,
}: ReviewWorkspaceProps) {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    createInitialWorkspaceState(initialResult)
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("review");
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [copiedMode, setCopiedMode] = useState<string | null>(null);

  const { decisionAreas, coverage, resolvedCount } = computeLiveCoverage(
    workspace.baseResult,
    workspace.userDecisions
  );

  async function handleCopy(mode: "client" | "brief" | "spec") {
    const content =
      mode === "client"
        ? formatClientMessage(workspace)
        : mode === "brief"
        ? formatFullBriefMarkdown(workspace)
        : formatDevSpecMarkdown(workspace);

    await navigator.clipboard.writeText(content);
    setCopiedMode(mode);
    setTimeout(() => setCopiedMode((prev) => (prev === mode ? null : prev)), 2000);
  }

  function handleSelectSpanItem(itemId: string) {
    setActiveTab("review");
    setActiveItemId(itemId);
    setTimeout(() => {
      const el = document.getElementById(`review-card-${itemId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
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

  function handleResetAll() {
    setWorkspace(createInitialWorkspaceState(workspace.baseResult));
  }

  function handleToggleDeliverable(id: string) {
    setWorkspace((prev) => ({
      ...prev,
      deliverablesChecked: {
        ...prev.deliverablesChecked,
        [id]: !prev.deliverablesChecked[id],
      },
    }));
  }

  function handleUpdateDeliverable(id: string, patch: Partial<DeliverableItem>) {
    setWorkspace((prev) => ({
      ...prev,
      deliverables: prev.deliverables.map((d) =>
        d.id === id ? { ...d, ...patch } : d
      ),
    }));
  }

  function handleAddDeliverable(title: string, description: string) {
    const id = `del_custom_${Date.now()}`;
    setWorkspace((prev) => ({
      ...prev,
      deliverables: [
        ...prev.deliverables,
        {
          id,
          title,
          description,
          status: "CONFIRMED_SCOPE",
          blocked_by_id: null,
          blocked_by_label: null,
        },
      ],
      deliverablesChecked: { ...prev.deliverablesChecked, [id]: false },
    }));
  }

  function handleDeleteDeliverable(id: string) {
    setWorkspace((prev) => ({
      ...prev,
      deliverables: prev.deliverables.filter((d) => d.id !== id),
    }));
  }

  function handleUpdateQuestion(id: string, patch: Partial<ClientQuestion>) {
    setWorkspace((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === id ? { ...q, ...patch } : q
      ),
    }));
  }

  function handleAddQuestion(priority: QuestionPriority, question: string) {
    const id = `q_custom_${Date.now()}`;
    setWorkspace((prev) => ({
      ...prev,
      questions: [
        ...prev.questions,
        {
          id,
          priority,
          area: "General",
          question,
          why_it_matters: "Added during review.",
          linked_gap_id: null,
        },
      ],
    }));
  }

  function handleDeleteQuestion(id: string) {
    setWorkspace((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== id),
    }));
  }

  function handleUpdateBrief(patch: Partial<DraftBrief>) {
    setWorkspace((prev) => ({
      ...prev,
      draftBrief: { ...prev.draftBrief, ...patch },
    }));
  }

  const tabs: { id: ActiveTab; label: string; badge?: number }[] = [
    {
      id: "review",
      label: "Review & Conflicts",
      badge:
        workspace.baseResult.conflicts.length +
        workspace.baseResult.unclear_items.length +
        workspace.baseResult.missing_decisions.length,
    },
    {
      id: "deliverables",
      label: "Deliverables Checklist",
      badge: workspace.deliverables.length,
    },
    {
      id: "questions",
      label: "Client Questions",
      badge: workspace.questions.length,
    },
    {
      id: "brief",
      label: "Editable Brief",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              New Request
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#0F2132] text-white text-[11px] font-bold">
                BR
              </span>
              <span className="font-display text-base font-bold text-[#0F2132]">
                BriefReady
              </span>
            </div>
          </div>

          {/* 3 Copy Modes + Reset */}
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => handleCopy("client")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F2132] hover:bg-slate-50 shrink-0 cursor-pointer"
            >
              {copiedMode === "client" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Mail className="h-3.5 w-3.5 text-slate-500" />
              )}
              {copiedMode === "client" ? "Copied!" : "Copy Client Message"}
            </button>

            <button
              type="button"
              onClick={() => handleCopy("brief")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F2132] hover:bg-slate-50 shrink-0 cursor-pointer"
            >
              {copiedMode === "brief" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <FileText className="h-3.5 w-3.5 text-slate-500" />
              )}
              {copiedMode === "brief" ? "Copied!" : "Copy Full Brief"}
            </button>

            <button
              type="button"
              onClick={() => handleCopy("spec")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2132] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#19334d] shrink-0 cursor-pointer"
            >
              {copiedMode === "spec" ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Code2 className="h-3.5 w-3.5" />
              )}
              {copiedMode === "spec" ? "Copied!" : "Copy SPEC.md"}
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              title="Reset all inline edits and locked decisions"
              className="hidden md:inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>
      </header>

      {/* Two-Pane Split Workspace */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Pane: Sticky Column Wrapper */}
          <div className="lg:col-span-5 lg:sticky lg:top-18 self-start">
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

          {/* Right Pane: 4 Structured Tabs */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50/70 px-3 pt-2 flex items-center gap-1 overflow-x-auto">
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? "border-[#0F2132] bg-white text-[#0F2132]"
                        : "border-transparent text-slate-500 hover:text-[#0F2132]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {typeof tab.badge === "number" && (
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                          active
                            ? "bg-[#0F2132] text-white"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="p-3.5 sm:p-4">
              {activeTab === "review" && (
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
              )}

              {activeTab === "deliverables" && (
                <DeliverablesTab
                  deliverables={workspace.deliverables}
                  checkedMap={workspace.deliverablesChecked}
                  onToggleChecked={handleToggleDeliverable}
                  onUpdateDeliverable={handleUpdateDeliverable}
                  onAddDeliverable={handleAddDeliverable}
                  onDeleteDeliverable={handleDeleteDeliverable}
                />
              )}

              {activeTab === "questions" && (
                <QuestionsTab
                  questions={workspace.questions}
                  userDecisions={workspace.userDecisions}
                  onUpdateQuestion={handleUpdateQuestion}
                  onAddQuestion={handleAddQuestion}
                  onDeleteQuestion={handleDeleteQuestion}
                  onResolveLinkedGap={handleResolve}
                  onUnlockGap={handleUnlock}
                />
              )}

              {activeTab === "brief" && (
                <EditableBriefTab
                  draftBrief={workspace.draftBrief}
                  onUpdateBrief={handleUpdateBrief}
                  onReset={handleResetAll}
                />
              )}
            </div>

            {/* Footer Copy Bar */}
            <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Edits &amp; locked decisions sync across all exports immediately.
              </span>
              <button
                type="button"
                onClick={() => handleCopy("brief")}
                className="inline-flex items-center gap-1 font-semibold text-[#0F2132] hover:underline cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedMode === "brief" ? "Brief Copied" : "Copy Brief (.md)"}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
