import {
  AnalyzeResponse,
  ClientQuestion,
  DecisionArea,
  DecisionAreaStatus,
  DeliverableItem,
  DraftBrief,
  SpecificationCoverage,
  UserDecision,
  WorkspaceState,
} from "./types";

export const TO_BE_CONFIRMED = "To be confirmed";

export function isToBeConfirmed(value: string | null | undefined): boolean {
  const cleaned = (value ?? "").trim().toLowerCase();
  return !cleaned || cleaned === "to be confirmed" || cleaned === "tbd";
}

export function createInitialWorkspaceState(result: AnalyzeResponse): WorkspaceState {
  const deliverablesChecked: Record<string, boolean> = {};
  for (const d of result.deliverables) {
    deliverablesChecked[d.id] = false;
  }

  return {
    baseResult: result,
    userDecisions: {},
    deliverables: result.deliverables.map((d) => ({ ...d })),
    deliverablesChecked,
    questions: result.client_questions.map((q) => ({ ...q })),
    draftBrief: {
      summary: result.draft_brief.summary,
      target_users: result.draft_brief.target_users || TO_BE_CONFIRMED,
      deliverables_and_pages: result.draft_brief.deliverables_and_pages || TO_BE_CONFIRMED,
      core_features: result.draft_brief.core_features || TO_BE_CONFIRMED,
      constraints_and_exclusions:
        result.draft_brief.constraints_and_exclusions || TO_BE_CONFIRMED,
      timeline_deadline: result.draft_brief.timeline_deadline || TO_BE_CONFIRMED,
      content_and_responsibilities:
        result.draft_brief.content_and_responsibilities || TO_BE_CONFIRMED,
      confirmed_scope_bullets: [...result.draft_brief.confirmed_scope_bullets],
      open_risks_note: result.draft_brief.open_risks_note,
    },
  };
}

export function applyResolution(
  state: WorkspaceState,
  params: {
    id: string;
    targetType: "UNCLEAR" | "MISSING" | "CONFLICT";
    area: string;
    title: string;
    decisionText: string;
  }
): WorkspaceState {
  const cleaned = params.decisionText.trim();
  if (!cleaned) return state;

  const nextDecisions: Record<string, UserDecision> = {
    ...state.userDecisions,
    [params.id]: {
      id: params.id,
      targetType: params.targetType,
      area: params.area,
      title: params.title,
      decisionText: cleaned,
    },
  };

  const nextDeliverables: DeliverableItem[] = state.deliverables.map((d) => {
    if (d.blocked_by_id === params.id) {
      return {
        ...d,
        status: "CONFIRMED_SCOPE",
        unblocked_by_decision: cleaned,
      };
    }
    return d;
  });

  const decisionBulletPrefix = `[User-Decided — ${params.title}]:`;
  const filteredBullets = state.draftBrief.confirmed_scope_bullets.filter(
    (b) => !b.startsWith(decisionBulletPrefix)
  );
  const nextDraftBrief: DraftBrief = {
    ...state.draftBrief,
    confirmed_scope_bullets: [
      ...filteredBullets,
      `${decisionBulletPrefix} ${cleaned}`,
    ],
  };

  // Auto-populate matching 'To be confirmed' brief field live when a gap resolves it
  const haystack = `${params.area} ${params.title}`.toLowerCase();
  const matchedKey = matchBriefFieldKey(haystack);
  if (matchedKey && isToBeConfirmed(nextDraftBrief[matchedKey])) {
    nextDraftBrief[matchedKey] = cleaned;
  }

  return {
    ...state,
    userDecisions: nextDecisions,
    deliverables: nextDeliverables,
    draftBrief: nextDraftBrief,
  };
}

type BriefStringKey =
  | "target_users"
  | "deliverables_and_pages"
  | "core_features"
  | "constraints_and_exclusions"
  | "timeline_deadline"
  | "content_and_responsibilities";

const BRIEF_FIELD_KEYWORDS: [BriefStringKey, RegExp][] = [
  ["timeline_deadline", /\b(timeline|deadline|launch|schedule|quickly|asap|date)\b/],
  ["content_and_responsibilities", /\b(content|copy|images?|assets?|responsib|ownership|hosting)\b/],
  ["deliverables_and_pages", /\b(pages?|deliverables?|screens?|sitemap|sections?)\b/],
  ["target_users", /\b(target users?|audience|who uses)\b/],
  ["constraints_and_exclusions", /\b(constraints?|budget|platform|stack|browser)\b/],
  ["core_features", /\b(features?|functionality|workflows?|actions?|core function)\b/],
];

function matchBriefFieldKey(text: string): BriefStringKey | null {
  for (const [key, pattern] of BRIEF_FIELD_KEYWORDS) {
    if (pattern.test(text)) {
      return key;
    }
  }
  return null;
}

export function unlockResolution(state: WorkspaceState, id: string): WorkspaceState {
  if (!state.userDecisions[id]) return state;

  const removed = state.userDecisions[id];
  const removedTitle = removed.title;
  const nextDecisions = { ...state.userDecisions };
  delete nextDecisions[id];

  const baseMap = new Map(state.baseResult.deliverables.map((d) => [d.id, d]));
  const nextDeliverables = state.deliverables.map((d) => {
    if (d.blocked_by_id === id) {
      const original = baseMap.get(d.id);
      return {
        ...d,
        status: original ? original.status : "BLOCKED",
        unblocked_by_decision: undefined,
      };
    }
    return d;
  });

  const prefix = `[User-Decided — ${removedTitle}]:`;
  const nextDraftBrief: DraftBrief = {
    ...state.draftBrief,
    confirmed_scope_bullets: state.draftBrief.confirmed_scope_bullets.filter(
      (b) => !b.startsWith(prefix)
    ),
  };

  for (const [key] of BRIEF_FIELD_KEYWORDS) {
    if (
      nextDraftBrief[key] === removed.decisionText &&
      isToBeConfirmed(state.baseResult.draft_brief[key])
    ) {
      nextDraftBrief[key] = TO_BE_CONFIRMED;
    }
  }

  return {
    ...state,
    userDecisions: nextDecisions,
    deliverables: nextDeliverables,
    draftBrief: nextDraftBrief,
  };
}

function matchesArea(
  area: DecisionArea,
  itemAreaId: string | null | undefined,
  itemAreaName: string | undefined
): boolean {
  if (itemAreaId && itemAreaId === area.id) return true;
  if (itemAreaName && itemAreaName.trim().toLowerCase() === area.name.trim().toLowerCase()) {
    return true;
  }
  return false;
}

export function computeLiveCoverage(
  base: AnalyzeResponse,
  userDecisions: Record<string, UserDecision>
): {
  decisionAreas: DecisionArea[];
  coverage: SpecificationCoverage;
  resolvedCount: number;
} {
  const unresolvedUnclear = base.unclear_items.filter((u) => !userDecisions[u.id]);
  const unresolvedMissing = base.missing_decisions.filter((m) => !userDecisions[m.id]);
  const unresolvedConflicts = base.conflicts.filter((c) => !userDecisions[c.id]);

  const decisionAreas: DecisionArea[] = base.decision_areas.map((area) => {
    const hasMissing = unresolvedMissing.some((m) =>
      matchesArea(area, m.area_id, m.area)
    );
    const hasUnclear = unresolvedUnclear.some((u) =>
      matchesArea(area, u.area_id, u.area)
    );
    const hasConflict = unresolvedConflicts.some(
      (c) => c.area_id === area.id
    );

    if (hasMissing) {
      return { ...area, status: "MISSING" as DecisionAreaStatus };
    }
    if (hasUnclear || hasConflict) {
      return { ...area, status: "UNCLEAR" as DecisionAreaStatus };
    }

    const hadResolvedInArea =
      base.missing_decisions.some(
        (m) => matchesArea(area, m.area_id, m.area) && Boolean(userDecisions[m.id])
      ) ||
      base.unclear_items.some(
        (u) => matchesArea(area, u.area_id, u.area) && Boolean(userDecisions[u.id])
      ) ||
      base.conflicts.some(
        (c) => c.area_id === area.id && Boolean(userDecisions[c.id])
      );

    if (hadResolvedInArea || area.status === "COVERED") {
      return {
        ...area,
        status: "COVERED" as DecisionAreaStatus,
        summary: hadResolvedInArea
          ? `${area.summary} (Resolved via User-Decided lock.)`
          : area.summary,
      };
    }

    return area;
  });

  const total_areas = decisionAreas.length;
  const covered_areas = decisionAreas.filter((a) => a.status === "COVERED").length;
  const open_blockers =
    unresolvedUnclear.length + unresolvedMissing.length + unresolvedConflicts.length;

  return {
    decisionAreas,
    coverage: {
      covered_areas,
      total_areas,
      open_blockers,
    },
    resolvedCount: Object.keys(userDecisions).length,
  };
}

export function getOpenQuestions(
  questions: ClientQuestion[],
  userDecisions: Record<string, UserDecision>
): ClientQuestion[] {
  return questions.filter((q) => !q.linked_gap_id || !userDecisions[q.linked_gap_id]);
}
