"""Domain-agnostic auditor: dynamic decision areas, referential integrity, and coverage."""

from __future__ import annotations

import re

from backend.schemas import (
    TO_BE_CONFIRMED,
    AnalyzeResponse,
    BriefFieldKey,
    ClientQuestion,
    ConfirmedItem,
    DecisionArea,
    DecisionAreaStatus,
    DeliverableItem,
    DraftBrief,
    LLMExtractionResult,
    MissingDecision,
    SpecificationCoverage,
    VerificationLog,
)
from backend.verifier import VerificationOutcome


def _build_and_derive_decision_areas(
    extraction: LLMExtractionResult,
    outcome: VerificationOutcome,
    missing_decisions: list[MissingDecision],
) -> list[DecisionArea]:
    """Build 3-6 dynamic decision areas and derive their status deterministically."""
    raw_areas = extraction.decision_areas[:6]

    # Fallback synthesis ONLY if the LLM returned zero areas
    if not raw_areas:
        seen_names: list[str] = []
        for collection in (
            outcome.confirmed_items,
            outcome.unclear_items,
            missing_decisions,
        ):
            for entry in collection:
                if entry.area and entry.area not in seen_names:
                    seen_names.append(entry.area)
        if not seen_names:
            seen_names = ["Core Scope"]
        raw_areas_list = [
            DecisionArea(
                id=f"area_{idx + 1}",
                name=name,
                status="COVERED",
                summary=f"Requirements and open choices for {name}.",
            )
            for idx, name in enumerate(seen_names[:6])
        ]
    else:
        raw_areas_list = [
            DecisionArea(
                id=a.id,
                name=a.name,
                status=a.status,
                summary=a.summary,
            )
            for a in raw_areas
        ]

    # Build lookup maps from area_id and lowercase area name -> area.id
    id_set = {a.id for a in raw_areas_list}
    name_to_id = {a.name.strip().lower(): a.id for a in raw_areas_list}
    default_area_id = raw_areas_list[0].id

    def _resolve_area_id(area_id: str | None, area_name: str | None) -> str:
        if area_id and area_id in id_set:
            return area_id
        if area_name:
            matched = name_to_id.get(area_name.strip().lower())
            if matched:
                return matched
        return default_area_id

    # Normalize area_id onto verified items so client Resolve & Lock maps 1:1
    for item in outcome.confirmed_items:
        item.area_id = _resolve_area_id(item.area_id, item.area)
    for item in outcome.unclear_items:
        item.area_id = _resolve_area_id(item.area_id, item.area)
    for item in missing_decisions:
        item.area_id = _resolve_area_id(item.area_id, item.area)
    for cf in outcome.conflicts:
        if cf.area_id not in id_set:
            cf.area_id = default_area_id

    # Derive each area's status deterministically from verified items & conflicts
    derived: list[DecisionArea] = []
    for area in raw_areas_list:
        has_missing = any(m.area_id == area.id for m in missing_decisions)
        has_unclear = any(u.area_id == area.id for u in outcome.unclear_items)
        has_conflict = any(cf.area_id == area.id for cf in outcome.conflicts)
        has_confirmed = any(c.area_id == area.id for c in outcome.confirmed_items)

        status: DecisionAreaStatus
        if has_missing:
            status = "MISSING"
        elif has_unclear or has_conflict:
            status = "UNCLEAR"
        elif has_confirmed:
            status = "COVERED"
        else:
            # No open gaps tied to this area; trust COVERED or keep LLM assessment if still pending
            status = area.status if area.status == "COVERED" else "COVERED"

        derived.append(
            DecisionArea(
                id=area.id,
                name=area.name,
                status=status,
                summary=area.summary,
            )
        )

    return derived


def _normalize_deliverables(
    extraction: LLMExtractionResult,
    outcome: VerificationOutcome,
    missing_decisions: list[MissingDecision],
) -> list[DeliverableItem]:
    """Ensure every BLOCKED deliverable points to a real gap/conflict ID."""
    gap_labels: dict[str, str] = {}
    for item in outcome.unclear_items:
        gap_labels[item.id] = item.title
    for item in missing_decisions:
        gap_labels[item.id] = item.title
    for item in outcome.conflicts:
        gap_labels[item.id] = item.summary

    fallback_gap_id = (
        missing_decisions[0].id
        if missing_decisions
        else (
            outcome.unclear_items[0].id
            if outcome.unclear_items
            else (outcome.conflicts[0].id if outcome.conflicts else None)
        )
    )

    normalized: list[DeliverableItem] = []
    for raw in extraction.deliverables:
        if raw.status == "BLOCKED":
            blocker_id = (
                raw.blocked_by_id
                if raw.blocked_by_id in gap_labels
                else fallback_gap_id
            )
            if blocker_id is None:
                normalized.append(
                    DeliverableItem(
                        id=raw.id,
                        title=raw.title,
                        description=raw.description,
                        status="CONFIRMED_SCOPE",
                        blocked_by_id=None,
                        blocked_by_label=None,
                    )
                )
            else:
                normalized.append(
                    DeliverableItem(
                        id=raw.id,
                        title=raw.title,
                        description=raw.description,
                        status="BLOCKED",
                        blocked_by_id=blocker_id,
                        blocked_by_label=gap_labels[blocker_id],
                    )
                )
        else:
            normalized.append(
                DeliverableItem(
                    id=raw.id,
                    title=raw.title,
                    description=raw.description,
                    status="CONFIRMED_SCOPE",
                    blocked_by_id=None,
                    blocked_by_label=None,
                )
            )

    return normalized


def _normalize_questions(
    extraction: LLMExtractionResult,
    outcome: VerificationOutcome,
    missing_decisions: list[MissingDecision],
) -> list[ClientQuestion]:
    """Enforce referential integrity: every client_question links to a real gap/conflict ID."""
    gap_by_id: dict[str, str] = {}
    area_to_gap: dict[str, str] = {}

    for cf in outcome.conflicts:
        gap_by_id[cf.id] = cf.id
        if cf.area_id:
            area_to_gap.setdefault(cf.area_id, cf.id)
    for m in missing_decisions:
        gap_by_id[m.id] = m.id
        area_to_gap.setdefault(m.area.strip().lower(), m.id)
        if m.area_id:
            area_to_gap.setdefault(m.area_id, m.id)
    for u in outcome.unclear_items:
        gap_by_id[u.id] = u.id
        area_to_gap.setdefault(u.area.strip().lower(), u.id)
        if u.area_id:
            area_to_gap.setdefault(u.area_id, u.id)

    fallback_gap_id = next(iter(gap_by_id), None)
    priority_rank = {"P0": 0, "P1": 1, "P2": 2}
    questions: list[ClientQuestion] = []

    for q in extraction.client_questions:
        if fallback_gap_id is None:
            # Zero open gaps exist at all; drop ungrounded filler questions
            continue

        linked_id = q.linked_gap_id if q.linked_gap_id in gap_by_id else None
        if linked_id is None:
            linked_id = area_to_gap.get(q.area.strip().lower(), fallback_gap_id)

        questions.append(
            ClientQuestion(
                id=q.id,
                priority=q.priority,
                area=q.area,
                question=q.question,
                why_it_matters=q.why_it_matters,
                linked_gap_id=linked_id,
            )
        )

    questions.sort(key=lambda q: priority_rank[q.priority])
    return questions


def compute_coverage(
    decision_areas: list[DecisionArea],
    outcome: VerificationOutcome,
    missing_decisions: list[MissingDecision],
) -> SpecificationCoverage:
    """Compute transparent coverage metrics from dynamic decision areas and open blockers."""
    total_areas = len(decision_areas)
    covered_areas = sum(1 for a in decision_areas if a.status == "COVERED")
    open_blockers = (
        len(outcome.unclear_items) + len(missing_decisions) + len(outcome.conflicts)
    )
    return SpecificationCoverage(
        covered_areas=covered_areas,
        total_areas=total_areas,
        open_blockers=open_blockers,
    )


_BRIEF_FIELD_RULES: tuple[tuple[BriefFieldKey, re.Pattern[str]], ...] = (
    (
        "timeline_deadline",
        re.compile(r"\b(timeline|deadline|launch|schedule|quickly|asap|timeframe|eta|dates?)\b"),
    ),
    (
        "content_and_responsibilities",
        re.compile(
            r"\b(content|copy|images?|media|assets?|responsibilit(?:y|ies)|owner(?:ship)?|hosting|domain|brand(?:ing)?)\b"
        ),
    ),
    (
        "deliverables_and_pages",
        re.compile(r"\b(pages?|deliverables?|screens?|sitemap|sections?|navigation|structure)\b"),
    ),
    (
        "target_users",
        re.compile(r"\b(target\s*users?|audience|personas?|roles?|who\s+uses)\b"),
    ),
    (
        "constraints_and_exclusions",
        re.compile(
            r"\b(constraints?|budget|platform|stack|browser|design|visual|modern|style|aesthetic|offline|sync|limit)\b"
        ),
    ),
    (
        "core_features",
        re.compile(
            r"\b(features?|functional(?:ity)?|workflows?|actions?|core\s+function|interactive|capabilit(?:y|ies))\b"
        ),
    ),
)


def _infer_brief_field(*parts: str | None) -> BriefFieldKey | None:
    """Match primary labels first so secondary impact notes (e.g. 'delays launch') don't misclassify."""
    for candidate in (parts[:-1] if len(parts) > 1 else parts):
        text = (candidate or "").lower()
        if not text:
            continue
        for field_key, pattern in _BRIEF_FIELD_RULES:
            if pattern.search(text):
                return field_key
    joined_primary = " ".join(p for p in parts[:-1] if p).lower() if len(parts) > 1 else ""
    if joined_primary:
        for field_key, pattern in _BRIEF_FIELD_RULES:
            if pattern.search(joined_primary):
                return field_key
    fallback_text = (parts[-1] or "").lower() if parts else ""
    if fallback_text:
        for field_key, pattern in _BRIEF_FIELD_RULES:
            if pattern.search(fallback_text):
                return field_key
    return None


_WORD_NUMBERS = {
    "one": "1",
    "two": "2",
    "three": "3",
    "four": "4",
    "five": "5",
    "six": "6",
    "seven": "7",
    "eight": "8",
    "nine": "9",
    "ten": "10",
}

_BRIEF_STOPWORDS = {
    "the", "a", "an", "to", "for", "of", "with", "and", "or", "in", "on", "by", "as", "at",
    "is", "are", "was", "were", "be", "will", "must", "can", "only", "all", "no", "not",
    "none", "per", "confirmed", "use", "used", "using", "user", "users", "client", "owner",
    "providers", "provides", "supplied", "supplies", "launch", "launching", "single", "strictly",
    "built", "build", "based", "there", "that", "this", "from", "into", "still", "needs",
}

_ARTIFACT_GENERIC_NOUNS = {
    "website", "site", "app", "application", "extension", "game", "tool", "platform",
    "portal", "project", "product", "system", "software", "tracker", "service",
}

_TIMELINE_CONCRETE_RE = re.compile(
    r"(?:\b\d+\b|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|week|weeks|month|months|quarter|year|years|day|days|q[1-4])\b)"
)

_GROUNDABLE_BRIEF_FIELDS: tuple[BriefFieldKey, ...] = (
    "target_users",
    "deliverables_and_pages",
    "core_features",
    "constraints_and_exclusions",
    "timeline_deadline",
    "content_and_responsibilities",
)


def _extract_tokens(text: str) -> set[str]:
    tokens = set(re.findall(r"[a-z0-9]+", text.lower()))
    expanded = set(tokens)
    for tok in tokens:
        if len(tok) > 3 and tok.endswith("s"):
            expanded.add(tok[:-1])
        if len(tok) > 4 and tok.endswith("ing"):
            expanded.add(tok[:-3])
    if "me" in tokens or "myself" in tokens:
        expanded.update({"personal", "individual", "single"})
    return expanded


def _extract_numbers(text: str) -> set[str]:
    nums = set(re.findall(r"\b\d+\b", text.lower()))
    for word, digit in _WORD_NUMBERS.items():
        if re.search(rf"\b{word}\b", text.lower()):
            nums.add(digit)
    return nums


def _is_brief_field_grounded(
    field_key: BriefFieldKey,
    field_value: str,
    source_text: str,
    confirmed_items: list[ConfirmedItem],
) -> bool:
    """Verify non-'To be confirmed' brief fields trace back to verified facts/source."""
    corpus_parts = [source_text]
    for item in confirmed_items:
        corpus_parts.extend(span.quote for span in item.spans)
        corpus_parts.append(item.title)
        corpus_parts.append(item.detail)
    corpus_text = " ".join(corpus_parts)

    corpus_numbers = _extract_numbers(corpus_text)
    val_numbers = _extract_numbers(field_value)
    if val_numbers - corpus_numbers:
        return False

    if field_key == "timeline_deadline":
        if not _TIMELINE_CONCRETE_RE.search(field_value.lower()):
            return False
        if not _TIMELINE_CONCRETE_RE.search(corpus_text.lower()):
            return False

    corpus_tokens = _extract_tokens(corpus_text)
    val_tokens = {
        tok for tok in _extract_tokens(field_value) if tok not in _BRIEF_STOPWORDS
    }
    if not val_tokens:
        return False

    non_artifact = val_tokens - _ARTIFACT_GENERIC_NOUNS
    if non_artifact:
        return bool(non_artifact & corpus_tokens)
    return bool(val_tokens & corpus_tokens)


def _normalize_draft_brief(
    raw: DraftBrief,
    source_text: str,
    outcome: VerificationOutcome,
    coverage: SpecificationCoverage,
) -> tuple[DraftBrief, list[str]]:
    """Guarantee canonical 'To be confirmed' markers and source-grounded brief fields."""
    data = raw.model_dump()
    ungrounded_fields: list[str] = []

    for field_key in _GROUNDABLE_BRIEF_FIELDS:
        candidate = str(data.get(field_key) or "").strip()
        validated = DraftBrief.model_validate({**data, "summary": raw.summary or "Draft"})
        normalized_val = getattr(validated, field_key)
        if normalized_val == TO_BE_CONFIRMED:
            data[field_key] = TO_BE_CONFIRMED
            continue
        if not _is_brief_field_grounded(
            field_key=field_key,
            field_value=normalized_val,
            source_text=source_text,
            confirmed_items=outcome.confirmed_items,
        ):
            data[field_key] = TO_BE_CONFIRMED
            ungrounded_fields.append(field_key)
        else:
            data[field_key] = candidate

    bullets = [b.strip() for b in raw.confirmed_scope_bullets if b and b.strip()]
    if not bullets and outcome.confirmed_items:
        bullets = [f"{item.title}: {item.detail}" for item in outcome.confirmed_items]
    data["confirmed_scope_bullets"] = bullets
    if not (raw.open_risks_note or "").strip() and coverage.open_blockers > 0:
        data["open_risks_note"] = (
            f"{coverage.open_blockers} open decision(s) still require confirmation before build starts."
        )
    if not (raw.summary or "").strip():
        data["summary"] = "Draft brief generated strictly from verified details in the request."
    return DraftBrief.model_validate(data), ungrounded_fields


def build_verified_response(
    source_text: str,
    extraction: LLMExtractionResult,
    outcome: VerificationOutcome,
    provider: str,
    model: str,
    latency_ms: int,
    used_fallback: bool,
    repair_attempted: bool,
) -> AnalyzeResponse:
    """Assemble the final verified, domain-agnostic `AnalyzeResponse` payload."""
    existing_ids = {m.id for m in extraction.missing_decisions}
    missing_decisions = [
        MissingDecision(
            id=m.id,
            area=m.area,
            area_id=m.area_id,
            brief_field=m.brief_field or _infer_brief_field(m.area, m.title, m.impact),
            title=m.title,
            impact=m.impact,
            suggested_options=m.suggested_options,
        )
        for m in extraction.missing_decisions
    ]
    for promoted in outcome.promoted_missing_decisions:
        if promoted.id not in existing_ids:
            if not promoted.brief_field:
                promoted.brief_field = _infer_brief_field(
                    promoted.area, promoted.title, promoted.impact
                )
            missing_decisions.append(promoted)
            existing_ids.add(promoted.id)

    for item in outcome.unclear_items:
        if not item.brief_field:
            item.brief_field = _infer_brief_field(item.area, item.title, item.why_unclear)
    for cf in outcome.conflicts:
        if not cf.brief_field:
            cf.brief_field = _infer_brief_field(cf.summary, cf.resolution_question)

    decision_areas = _build_and_derive_decision_areas(
        extraction=extraction,
        outcome=outcome,
        missing_decisions=missing_decisions,
    )
    deliverables = _normalize_deliverables(
        extraction=extraction,
        outcome=outcome,
        missing_decisions=missing_decisions,
    )
    questions = _normalize_questions(
        extraction=extraction,
        outcome=outcome,
        missing_decisions=missing_decisions,
    )
    coverage = compute_coverage(
        decision_areas=decision_areas,
        outcome=outcome,
        missing_decisions=missing_decisions,
    )

    normalized_brief, ungrounded_fields = _normalize_draft_brief(
        raw=extraction.draft_brief,
        source_text=source_text,
        outcome=outcome,
        coverage=coverage,
    )

    checks_passed = [
        "Pydantic structured output schema validated",
        "Deterministic verbatim span check executed",
        "Dynamic decision areas derived deterministically",
        "Referential integrity enforced across blockers & questions",
        "Overlapping highlight segments resolved cleanly",
    ]
    if outcome.deduped_unclear_spans_count > 0:
        checks_passed.append(
            f"Prevented double-tagging on {outcome.deduped_unclear_spans_count} confirmed span(s)"
        )
    if outcome.downgraded_items_count == 0 and not outcome.rejected_quotes:
        checks_passed.append("100% of proposed quotes matched verbatim in source")
    if ungrounded_fields:
        checks_passed.append(
            f"Reset {len(ungrounded_fields)} ungrounded draft brief field(s) to To be confirmed"
        )
    else:
        checks_passed.append("All draft brief fields grounded against verified evidence")

    verification_log = VerificationLog(
        provider=provider,
        model=model,
        latency_ms=latency_ms,
        used_fallback=used_fallback,
        repair_attempted=repair_attempted,
        total_quotes_proposed=outcome.total_quotes_proposed,
        verified_quotes_count=outcome.verified_quotes_count,
        rejected_quotes=outcome.rejected_quotes,
        downgraded_items_count=outcome.downgraded_items_count,
        dropped_conflicts_count=outcome.dropped_conflicts_count,
        ungrounded_brief_fields=ungrounded_fields,
        checks_passed=checks_passed,
    )

    return AnalyzeResponse(
        source_text=source_text,
        specification_coverage=coverage,
        decision_areas=decision_areas,
        confirmed_items=outcome.confirmed_items,
        unclear_items=outcome.unclear_items,
        missing_decisions=missing_decisions,
        conflicts=outcome.conflicts,
        deliverables=deliverables,
        client_questions=questions,
        draft_brief=normalized_brief,
        highlight_segments=outcome.highlight_segments,
        verification_log=verification_log,
    )
