"""Explicit opt-in deterministic rule-based scanner when live AI providers fail (502/offline).

Never invoked silently: runs only when the user clicks 'Run Rule-Based Scan (AI Offline)'.
Every quote is verified verbatim against `source_text` via `backend.verifier`, and all
unstated brief fields stay strictly marked 'To be confirmed'.
"""

from __future__ import annotations

import re

from backend.schemas import (
    TO_BE_CONFIRMED,
    DraftBrief,
    LLMExtractionResult,
    RawClientQuestion,
    RawConfirmedItem,
    RawDecisionArea,
    RawDeliverableItem,
    RawMissingDecision,
    RawUnclearItem,
)

_VAGUE_TERMS: tuple[tuple[str, str, str], ...] = (
    (
        r"\bmodern\b",
        "Subjective 'modern' visual expectation",
        "Visual style, typography, and layout references are not defined.",
    ),
    (
        r"\bsimple\b",
        "Unbounded 'simple' scope phrasing",
        "Does not specify exact screens, user flows, or exclusions.",
    ),
    (
        r"\b(quickly|asap|fast|soon|urgently?)\b",
        "Unbounded delivery timeframe wording",
        "No concrete target launch date or delivery milestone is stated.",
    ),
    (
        r"\b(clean|minimal|nice|easy|affordable|cheap)\b",
        "Subjective quality or budget expectation",
        "Quality, UX, or cost targets lack measurable acceptance criteria.",
    ),
)

_EXPLICIT_BOUNDARIES: tuple[tuple[str, str, str], ...] = (
    (
        r"\b(just for me|personal use|only for me)\b",
        "Personal single-user scope",
        "Explicitly scoped for individual personal use.",
    ),
    (
        r"\b(no login|no auth(?:entication)?|without login)\b",
        "Authentication explicitly excluded",
        "User accounts and login flows are out of scope.",
    ),
    (
        r"\b(no backend|static|offline(?:-only)?|local(?:\s+only)?)\b",
        "Offline / static execution constraint",
        "Explicitly constrains backend/cloud dependencies.",
    ),
)


def extract_offline_rule_based(source_text: str) -> LLMExtractionResult:
    """Deterministically flag vague wording and missing decisions without fabricating scope."""
    confirmed_items: list[RawConfirmedItem] = []
    unclear_items: list[RawUnclearItem] = []
    missing_decisions: list[RawMissingDecision] = []
    questions: list[RawClientQuestion] = []
    deliverables: list[RawDeliverableItem] = []

    lowered = source_text.lower()

    # 1. Explicit page count or concrete month-day clue
    pages_match = re.search(r"\b(\d+)\s*-?\s*pages?\b", source_text, flags=re.IGNORECASE)
    date_match = re.search(
        r"\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}\b",
        source_text,
        flags=re.IGNORECASE,
    )

    deliverables_text = TO_BE_CONFIRMED
    if pages_match:
        verbatim = pages_match.group(0)
        deliverables_text = verbatim
        confirmed_items.append(
            RawConfirmedItem(
                id="conf_pages",
                title="Page count stated",
                detail=f"Explicit page scope noted: {verbatim}.",
                area="Pages & Scope",
                area_id="area_scope",
                quotes=[verbatim],
            )
        )

    timeline_text = TO_BE_CONFIRMED
    if date_match:
        verbatim = date_match.group(0)
        timeline_text = verbatim
        confirmed_items.append(
            RawConfirmedItem(
                id="conf_date",
                title="Target date mentioned",
                detail=f"Explicit date noted: {verbatim}.",
                area="Timeline & Launch",
                area_id="area_timeline",
                quotes=[verbatim],
            )
        )

    constraints_list: list[str] = []
    for idx, (pattern, title, detail) in enumerate(_EXPLICIT_BOUNDARIES, start=1):
        m = re.search(pattern, source_text, flags=re.IGNORECASE)
        if m:
            quote = source_text[m.start() : m.end()]
            constraints_list.append(quote)
            confirmed_items.append(
                RawConfirmedItem(
                    id=f"conf_bound_{idx}",
                    title=title,
                    detail=detail,
                    area="Constraints & Scope",
                    area_id="area_scope",
                    quotes=[quote],
                )
            )

    # 2. Subjective / vague phrases
    for idx, (pattern, title, why) in enumerate(_VAGUE_TERMS, start=1):
        m = re.search(pattern, source_text, flags=re.IGNORECASE)
        if m:
            quote = source_text[m.start() : m.end()]
            is_time = bool(re.search(r"quickly|asap|fast|soon|urgent", quote, re.IGNORECASE))
            unc_id = f"unc_rule_{idx}"
            unclear_items.append(
                RawUnclearItem(
                    id=unc_id,
                    title=title,
                    why_unclear=why,
                    area="Timeline & Launch" if is_time else "Visual & Scope Clarity",
                    area_id="area_timeline" if is_time else "area_scope",
                    brief_field="timeline_deadline" if is_time else "constraints_and_exclusions",
                    quotes=[quote],
                    suggested_options=[
                        {
                            "label": "1-week MVP launch" if is_time else "Clean minimal spec",
                            "decision": (
                                "Target MVP launch within 1 week"
                                if is_time
                                else "Use a clean, minimal component layout with 1 primary flow"
                            ),
                            "tradeoff": "Fastest to align and ship",
                        },
                        {
                            "label": "2-week standard build" if is_time else "Match client examples",
                            "decision": (
                                "Target launch within 2 weeks after kickoff"
                                if is_time
                                else "Align visual look against 2 client-supplied reference links"
                            ),
                            "tradeoff": "Balances polish and timeline certainty",
                        },
                    ],
                )
            )
            questions.append(
                RawClientQuestion(
                    id=f"q_unc_{idx}",
                    priority="P0" if is_time else "P1",
                    area="Timeline & Launch" if is_time else "Visual & Scope Clarity",
                    question=(
                        f"What specific launch date counts as '{quote}'?"
                        if is_time
                        else f"What concrete standard or example defines '{quote}'?"
                    ),
                    why_it_matters=why,
                    linked_gap_id=unc_id,
                )
            )

    # 3. Core unconfirmed essentials
    if not pages_match:
        missing_decisions.append(
            RawMissingDecision(
                id="miss_rule_pages",
                area="Pages & Scope",
                area_id="area_scope",
                brief_field="deliverables_and_pages",
                title="Exact deliverables, pages, or screens required",
                impact="Defines concrete build scope and prevents open-ended deliverables.",
                suggested_options=[
                    {
                        "label": "Single landing / tool view",
                        "decision": "Single primary screen covering the core action",
                        "tradeoff": "Fastest scope with minimal routing",
                    },
                    {
                        "label": "3–5 core views",
                        "decision": "Multi-page/multi-view layout with navigation",
                        "tradeoff": "Covers fuller product structure",
                    },
                ],
            )
        )
        questions.append(
            RawClientQuestion(
                id="q_miss_pages",
                priority="P0",
                area="Pages & Scope",
                question="Which exact pages, screens, or deliverables are included in v1?",
                why_it_matters="Locks initial build size.",
                linked_gap_id="miss_rule_pages",
            )
        )

    missing_decisions.append(
        RawMissingDecision(
            id="miss_rule_features",
            area="Core Functionality",
            area_id="area_features",
            brief_field="core_features",
            title="Required actions, inputs, and persistence rules",
            impact="Clarifies interactive workflows and storage requirements.",
            suggested_options=[
                {
                    "label": "Static / local state only",
                    "decision": "Local browser state with zero external backend",
                    "tradeoff": "Simple and instant to ship",
                },
                {
                    "label": "Interactive form + storage",
                    "decision": "Include form submission and persistent storage",
                    "tradeoff": "Supports multi-step workflows",
                },
            ],
        )
    )
    questions.append(
        RawClientQuestion(
            id="q_miss_features",
            priority="P0",
            area="Core Functionality",
            question="What must users be able to do end-to-end on day one?",
            why_it_matters="Prevents missing core logic.",
            linked_gap_id="miss_rule_features",
        )
    )

    if "copy" not in lowered and "images" not in lowered and "content" not in lowered:
        missing_decisions.append(
            RawMissingDecision(
                id="miss_rule_owner",
                area="Content & Responsibilities",
                area_id="area_ownership",
                brief_field="content_and_responsibilities",
                title="Who provides final copy, imagery, domain, and hosting",
                impact="Avoids launch delays waiting on missing client assets.",
                suggested_options=[
                    {
                        "label": "Client supplies assets",
                        "decision": "Client provides copy, logos, and imagery before UI finalization",
                        "tradeoff": "Accurate branding from day one",
                    },
                    {
                        "label": "Placeholder copy in v1",
                        "decision": "Build with structured placeholders while client drafts content",
                        "tradeoff": "Keeps engineering moving unblocked",
                    },
                ],
            )
        )
        questions.append(
            RawClientQuestion(
                id="q_miss_owner",
                priority="P1",
                area="Content & Responsibilities",
                question="Who will provide the final copy, assets, domain, and hosting?",
                why_it_matters="Establishes clear handoff ownership.",
                linked_gap_id="miss_rule_owner",
            )
        )

    deliverables.extend(
        [
            RawDeliverableItem(
                id="del_rule_1",
                title="Pages & Core Structure",
                description="Primary views and navigation scoped from client decisions.",
                status="CONFIRMED_SCOPE" if pages_match else "BLOCKED",
                blocked_by_id=None if pages_match else "miss_rule_pages",
            ),
            RawDeliverableItem(
                id="del_rule_2",
                title="Core Interactive Workflows",
                description="Functional behavior and persistence per finalized scope.",
                status="BLOCKED",
                blocked_by_id="miss_rule_features",
            ),
            RawDeliverableItem(
                id="del_rule_3",
                title="Content, Assets & Deployment Setup",
                description="Copy integration, assets, and hosting handoff.",
                status="BLOCKED"
                if any(m.id == "miss_rule_owner" for m in missing_decisions)
                else "CONFIRMED_SCOPE",
                blocked_by_id=(
                    "miss_rule_owner"
                    if any(m.id == "miss_rule_owner" for m in missing_decisions)
                    else None
                ),
            ),
        ]
    )

    areas = [
        RawDecisionArea(
            id="area_scope",
            name="Pages & Scope",
            status="COVERED" if pages_match else "MISSING",
            summary="Explicit scope boundaries and deliverables audit.",
        ),
        RawDecisionArea(
            id="area_features",
            name="Core Functionality",
            status="MISSING",
            summary="Functional requirements and workflows need confirmation.",
        ),
        RawDecisionArea(
            id="area_timeline",
            name="Timeline & Launch",
            status="COVERED" if date_match else "UNCLEAR",
            summary="Launch schedule and subjective timing phrases checked.",
        ),
        RawDecisionArea(
            id="area_ownership",
            name="Content & Responsibilities",
            status="MISSING",
            summary="Ownership of copy, assets, and hosting.",
        ),
    ]

    return LLMExtractionResult(
        decision_areas=areas,
        confirmed_items=confirmed_items,
        unclear_items=unclear_items,
        missing_decisions=missing_decisions,
        conflicts=[],
        deliverables=deliverables,
        client_questions=questions,
        draft_brief=DraftBrief(
            summary="Offline deterministic scan extracted explicit phrasing and flagged unconfirmed decisions.",
            target_users=TO_BE_CONFIRMED,
            deliverables_and_pages=deliverables_text,
            core_features=TO_BE_CONFIRMED,
            constraints_and_exclusions="; ".join(constraints_list) if constraints_list else TO_BE_CONFIRMED,
            timeline_deadline=timeline_text,
            content_and_responsibilities=TO_BE_CONFIRMED,
            confirmed_scope_bullets=[
                f"{c.title}: {c.detail}" for c in confirmed_items
            ],
            open_risks_note="Run while AI providers were unavailable—verify scope and lock open decisions cleanly.",
        ),
    )
