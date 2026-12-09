import { computeLiveCoverage, getOpenQuestions } from "./resolve";
import { WorkspaceState } from "./types";

export function formatClientMessage(state: WorkspaceState): string {
  const { baseResult, draftBrief, questions, userDecisions } = state;
  const openQuestions = getOpenQuestions(questions, userDecisions);

  const lines: string[] = [
    "Hi,",
    "",
    "Thanks for sharing the project request. Before development starts, here is what is confirmed from your message and the key decisions we still need confirmed:",
    "",
    "Confirmed from your message:",
  ];

  if (baseResult.confirmed_items.length > 0) {
    for (const item of baseResult.confirmed_items) {
      const quoteStr = item.spans[0]?.quote ? ` ("${item.spans[0].quote}")` : "";
      lines.push(`- ${item.title}${quoteStr}`);
    }
  } else {
    for (const bullet of draftBrief.confirmed_scope_bullets) {
      lines.push(`- ${bullet}`);
    }
  }

  const decisions = Object.values(userDecisions);
  if (decisions.length > 0) {
    lines.push("", "Decisions locked during review:");
    for (const d of decisions) {
      lines.push(`- ${d.title}: ${d.decisionText}`);
    }
  }

  if (openQuestions.length > 0) {
    lines.push("", "Questions to confirm before building:");
    openQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. [${q.priority}] ${q.question}`);
    });
  } else {
    lines.push(
      "",
      "All identified specification gaps are resolved—ready to confirm deliverables and start!"
    );
  }

  lines.push(
    "",
    "Let us know your answers so we can finalize scope and start cleanly."
  );
  return lines.join("\n");
}

export function formatFullBriefMarkdown(state: WorkspaceState): string {
  const { baseResult, deliverables, deliverablesChecked, draftBrief, questions, userDecisions } =
    state;
  const { coverage, decisionAreas } = computeLiveCoverage(baseResult, userDecisions);

  const lines: string[] = [
    "# Project Brief (BriefReady Verified Output)",
    "",
    `> **Specification Coverage:** ${coverage.covered_areas}/${coverage.total_areas} areas covered · **Open Blockers:** ${coverage.open_blockers}`,
    "",
    "## Summary",
    draftBrief.summary,
    "",
    "## Core Project Specifications",
    `- **Target Users:** ${draftBrief.target_users}`,
    `- **Deliverables & Pages:** ${draftBrief.deliverables_and_pages}`,
    `- **Core Features:** ${draftBrief.core_features}`,
    `- **Timeline / Deadline:** ${draftBrief.timeline_deadline}`,
    `- **Content & Responsibilities:** ${draftBrief.content_and_responsibilities}`,
    `- **Constraints & Exclusions:** ${draftBrief.constraints_and_exclusions}`,
    "",
    "## Confirmed Scope",
    ...draftBrief.confirmed_scope_bullets.map((b) => `- ${b}`),
    "",
    "## Verified Evidence from Original Request",
  ];

  for (const c of baseResult.confirmed_items) {
    const quotes = c.spans.map((s) => `"${s.quote}"`).join(", ");
    lines.push(
      `- **[CONFIRMED] ${c.title}** (${c.area}): ${c.detail}${quotes ? ` — Source: ${quotes}` : ""}`
    );
  }

  for (const u of baseResult.unclear_items) {
    const resolved = userDecisions[u.id];
    const quotes = u.spans.map((s) => `"${s.quote}"`).join(", ");
    if (resolved) {
      lines.push(`- **[USER-DECIDED] ${u.title}**: ${resolved.decisionText}`);
    } else {
      lines.push(
        `- **[UNCLEAR] ${u.title}**: ${u.why_unclear}${quotes ? ` — Source: ${quotes}` : ""}`
      );
    }
  }

  for (const m of baseResult.missing_decisions) {
    const resolved = userDecisions[m.id];
    if (resolved) {
      lines.push(`- **[USER-DECIDED] ${m.area} — ${m.title}**: ${resolved.decisionText}`);
    } else {
      lines.push(`- **[MISSING] ${m.area} — ${m.title}**: ${m.impact}`);
    }
  }

  if (baseResult.conflicts.length > 0) {
    lines.push("", "## Contradictions / Conflicts");
    for (const cf of baseResult.conflicts) {
      const resolved = userDecisions[cf.id];
      lines.push(
        `- ${cf.summary} ("${cf.span_a.quote}" vs "${cf.span_b.quote}")` +
          (resolved ? ` -> **[USER-DECIDED]:** ${resolved.decisionText}` : "")
      );
    }
  }

  lines.push("", "## Deliverables Checklist");
  for (const d of deliverables) {
    const check = deliverablesChecked[d.id] ? "x" : " ";
    const tag =
      d.status === "USER_DECIDED"
        ? `User-Decided (${d.unblocked_by_decision || "Locked"})`
        : d.status === "CONFIRMED_SCOPE"
        ? d.unblocked_by_decision
          ? `Confirmed Scope (Unblocked: ${d.unblocked_by_decision})`
          : "Confirmed Scope"
        : `BLOCKED — Needs: ${d.blocked_by_label || d.blocked_by_id || "Decision"}`;
    lines.push(`- [${check}] **${d.title}** [${tag}] — ${d.description}`);
  }

  lines.push("", "## Questions");
  for (const q of questions) {
    const resolved = q.linked_gap_id ? userDecisions[q.linked_gap_id] : undefined;
    lines.push(
      `- **[${q.priority}]** ${q.question}` +
        (resolved ? ` *(Resolved: ${resolved.decisionText})*` : "")
    );
  }

  if (draftBrief.open_risks_note.trim()) {
    lines.push("", "## Open Risks Note", draftBrief.open_risks_note);
  }

  lines.push(
    "",
    "## Decision Areas",
    ...decisionAreas.map((a) => `- **${a.name} [${a.status}]**: ${a.summary}`)
  );

  return lines.join("\n");
}

export function formatDevSpecMarkdown(state: WorkspaceState): string {
  const { baseResult, deliverables, draftBrief, userDecisions } = state;
  const { decisionAreas, coverage } = computeLiveCoverage(baseResult, userDecisions);
  const decisions = Object.values(userDecisions);
  const openUnclear = baseResult.unclear_items.filter((u) => !userDecisions[u.id]);
  const openMissing = baseResult.missing_decisions.filter((m) => !userDecisions[m.id]);
  const openConflicts = baseResult.conflicts.filter((c) => !userDecisions[c.id]);

  const lines: string[] = [
    "# SPEC.md — Engineering Handoff",
    "",
    `Generated by BriefReady | Coverage: ${coverage.covered_areas}/${coverage.total_areas} areas covered | Open Blockers: ${coverage.open_blockers}`,
    "",
    "## Product Intent",
    draftBrief.summary,
    "",
    `- **Target Users:** ${draftBrief.target_users}`,
    `- **Deliverables & Pages:** ${draftBrief.deliverables_and_pages}`,
    `- **Core Features:** ${draftBrief.core_features}`,
    `- **Timeline / Deadline:** ${draftBrief.timeline_deadline}`,
    `- **Content & Responsibilities:** ${draftBrief.content_and_responsibilities}`,
    `- **Constraints & Exclusions:** ${draftBrief.constraints_and_exclusions}`,
    "",
    "## 1. Verified Facts & Boundaries (Quote-Backed)",
  ];

  if (baseResult.confirmed_items.length === 0) {
    lines.push("- None strictly verified by exact quote span.");
  } else {
    for (const c of baseResult.confirmed_items) {
      const spans = c.spans.map((s) => `"${s.quote}" [${s.start}:${s.end}]`).join("; ");
      lines.push(`- **${c.title}** (${c.area}): ${c.detail} | Evidence: ${spans}`);
    }
  }

  lines.push("", "## 2. User-Locked Engineering Decisions (User-Decided)");
  if (decisions.length === 0) {
    lines.push("- No inline user decisions locked yet.");
  } else {
    for (const d of decisions) {
      lines.push(`- **${d.area} — ${d.title}:** ${d.decisionText}`);
    }
  }

  lines.push("", "## 3. Unresolved Blockers — DO NOT ASSUME OR INVENT");
  if (openConflicts.length + openMissing.length + openUnclear.length === 0) {
    lines.push("- None. All identified specification blockers are resolved.");
  } else {
    for (const cf of openConflicts) {
      lines.push(
        `- **[CONFLICT]** ${cf.summary} ("${cf.span_a.quote}" vs "${cf.span_b.quote}") -> Ask: ${cf.resolution_question}`
      );
    }
    for (const m of openMissing) {
      lines.push(`- **[MISSING — ${m.area}]** ${m.title}: ${m.impact}`);
    }
    for (const u of openUnclear) {
      lines.push(`- **[UNCLEAR — ${u.area}]** ${u.title}: ${u.why_unclear}`);
    }
  }

  lines.push("", "## 4. Decision Areas");
  for (const a of decisionAreas) {
    lines.push(`- **${a.name} [${a.status}]:** ${a.summary}`);
  }

  lines.push("", "## 5. Deliverables");
  for (const d of deliverables) {
    const stateLabel =
      d.status === "USER_DECIDED"
        ? `User-Decided (${d.unblocked_by_decision || "Locked"})`
        : d.status === "CONFIRMED_SCOPE"
        ? d.unblocked_by_decision
          ? "CONFIRMED (UNBLOCKED)"
          : "CONFIRMED"
        : `BLOCKED (${d.blocked_by_label || "Open Gap"})`;
    lines.push(`- **[${stateLabel}] ${d.title}:** ${d.description}`);
  }

  lines.push("", "## Original Verbatim Request", "```text", baseResult.source_text, "```");
  return lines.join("\n");
}
