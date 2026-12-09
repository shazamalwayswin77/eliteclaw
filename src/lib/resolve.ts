import {
  AnalyzeResponse,
  BriefFieldKey,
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
  const matchedKey = resolveBriefFieldForGap(
    state.baseResult,
    params.id,
    params.area,
    params.title
  );
  if (matchedKey) {
    const baseVal = state.baseResult.draft_brief[matchedKey] || TO_BE_CONFIRMED;
    if (isToBeConfirmed(baseVal)) {
      nextDraftBrief[matchedKey] = buildResolvedFieldValue(
        baseVal,
        nextDecisions,
        state.baseResult,
        matchedKey
      );
    }
  }

  return {
    ...state,
    userDecisions: nextDecisions,
    deliverables: nextDeliverables,
    draftBrief: nextDraftBrief,
  };
}

function resolveBriefFieldForGap(
  base: AnalyzeResponse,
  gapId: string,
  area: string,
  title: string
): BriefFieldKey | null {
  const fromUnclear = base.unclear_items.find((u) => u.id === gapId)?.brief_field;
  if (fromUnclear) return fromUnclear;
  const fromMissing = base.missing_decisions.find((m) => m.id === gapId)?.brief_field;
  if (fromMissing) return fromMissing;
  const fromConflict = base.conflicts.find((c) => c.id === gapId)?.brief_field;
  if (fromConflict) return fromConflict;
  return matchBriefFieldKey(`${area} ${title}`.toLowerCase());
}

function buildResolvedFieldValue(
  baseValue: string,
  allDecisions: Record<string, UserDecision>,
  base: AnalyzeResponse,
  targetField: BriefFieldKey
): string {
  if (!isToBeConfirmed(baseValue)) {
    return baseValue;
  }
  const matchingTexts: string[] = [];
  for (const dec of Object.values(allDecisions)) {
    const field = resolveBriefFieldForGap(base, dec.id, dec.area, dec.title);
    if (field === targetField && dec.decisionText.trim()) {
      if (!matchingTexts.includes(dec.decisionText.trim())) {
        matchingTexts.push(dec.decisionText.trim());
      }
    }
  }
  return matchingTexts.length > 0 ? matchingTexts.join(" · ") : TO_BE_CONFIRMED;
}

const BRIEF_FIELD_KEYWORDS: [BriefFieldKey, RegExp][] = [
  ["timeline_deadline", /\b(timeline|deadline|launch|schedule|quickly|asap|timeframe|eta|dates?)\b/],
  ["content_and_responsibilities", /\b(content|copy|images?|media|assets?|responsibilit(?:y|ies)|owner(?:ship)?|hosting|domain|brand(?:ing)?)\b/],
  ["deliverables_and_pages", /\b(pages?|deliverables?|screens?|sitemap|sections?|navigation|structure)\b/],
  ["target_users", /\b(target\s*users?|audience|personas?|roles?|who\s+uses)\b/],
  ["constraints_and_exclusions", /\b(constraints?|budget|platform|stack|browser|design|visual|modern|style|aesthetic|offline|sync|limit)\b/],
  ["core_features", /\b(features?|functional(?:ity)?|workflows?|actions?|core\s+function|interactive|capabilit(?:y|ies))\b/],
];

function matchBriefFieldKey(text: string): BriefFieldKey | null {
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
    const baseVal = state.baseResult.draft_brief[key] || TO_BE_CONFIRMED;
    if (isToBeConfirmed(baseVal) && nextDraftBrief[key] !== TO_BE_CONFIRMED) {
      const prevVal = buildResolvedFieldValue(
        baseVal,
        state.userDecisions,
        state.baseResult,
        key
      );
      if (nextDraftBrief[key] === prevVal) {
        nextDraftBrief[key] = buildResolvedFieldValue(
          baseVal,
          nextDecisions,
          state.baseResult,
          key
        );
      }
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
