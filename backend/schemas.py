"""Strict Pydantic schemas for domain-agnostic BriefReady extraction and verification."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field, field_validator


DecisionAreaStatus = Literal["COVERED", "UNCLEAR", "MISSING"]
DeliverableStatus = Literal["CONFIRMED_SCOPE", "USER_DECIDED", "BLOCKED"]
QuestionPriority = Literal["P0", "P1", "P2"]
HighlightKind = Literal["PLAIN", "CONFIRMED", "UNCLEAR", "CONFLICT"]
BriefFieldKey = Literal[
    "target_users",
    "deliverables_and_pages",
    "core_features",
    "constraints_and_exclusions",
    "timeline_deadline",
    "content_and_responsibilities",
]

_VALID_BRIEF_FIELDS = {
    "target_users",
    "deliverables_and_pages",
    "core_features",
    "constraints_and_exclusions",
    "timeline_deadline",
    "content_and_responsibilities",
}


def _coerce_brief_field_key(value: object) -> BriefFieldKey | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip().lower()
    if cleaned in _VALID_BRIEF_FIELDS:
        return cleaned  # type: ignore[return-value]
    return None

TO_BE_CONFIRMED = "To be confirmed"

_BRIEF_PLACEHOLDERS = {
    "",
    "tbd",
    "to be confirmed",
    "to be decided",
    "unknown",
    "unspecified",
    "not specified",
    "not stated",
    "not mentioned",
    "none",
    "none stated",
    "none mentioned",
    "n/a",
    "na",
    "pending",
}

_VAGUE_DEADLINE_ONLY = {
    "quickly",
    "quick",
    "asap",
    "as soon as possible",
    "fast",
    "soon",
    "urgent",
    "urgently",
    "immediately",
}


class DecisionOption(BaseModel):
    """Clickable suggested option to resolve an unclear or missing item."""

    label: str
    decision: str
    tradeoff: str = ""


def _coerce_suggested_options(value: object) -> list[DecisionOption]:
    """Normalize LLM-proposed option lists cleanly without fragile parse failures."""
    if not value or not isinstance(value, list):
        return []
    normalized: list[DecisionOption] = []
    for raw in value[:3]:
        if isinstance(raw, DecisionOption):
            label = raw.label.strip()
            decision = raw.decision.strip()
            tradeoff = raw.tradeoff.strip()
        elif isinstance(raw, str):
            text = raw.strip()
            if not text:
                continue
            label = text if len(text) <= 42 else f"{text[:39].rstrip()}..."
            decision = text
            tradeoff = ""
        elif isinstance(raw, dict):
            label = str(
                raw.get("label")
                or raw.get("title")
                or raw.get("option")
                or raw.get("decision")
                or ""
            ).strip()
            decision = str(
                raw.get("decision")
                or raw.get("text")
                or raw.get("value")
                or label
            ).strip()
            tradeoff = str(
                raw.get("tradeoff")
                or raw.get("rationale")
                or raw.get("note")
                or ""
            ).strip()
        else:
            continue

        if label and decision:
            normalized.append(
                DecisionOption(label=label, decision=decision, tradeoff=tradeoff)
            )
    return normalized


def _normalize_brief_field(value: object, *, is_timeline: bool = False) -> str:
    if value is None:
        return TO_BE_CONFIRMED
    text = str(value).strip()
    lowered = text.lower().strip(".!?")
    if lowered in _BRIEF_PLACEHOLDERS:
        return TO_BE_CONFIRMED
    if is_timeline and lowered in _VAGUE_DEADLINE_ONLY:
        return TO_BE_CONFIRMED
    return text


class AnalyzeRequest(BaseModel):
    """Incoming raw project request pasted by the user."""

    request_text: str = Field(..., description="Raw messy client/founder request text.")

    @field_validator("request_text")
    @classmethod
    def validate_request_text(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError(
                "Please enter a project request to analyze."
            )
        if len(cleaned) > 8000:
            raise ValueError(
                "Request text must be 8,000 characters or fewer for reliable review."
            )
        return cleaned


# ---------------------------------------------------------------------------
# Raw LLM Extraction Models (untrusted until passed through verifier + auditor)
# ---------------------------------------------------------------------------


class RawDecisionArea(BaseModel):
    id: str
    name: str
    status: DecisionAreaStatus = "MISSING"
    summary: str


class RawConfirmedItem(BaseModel):
    id: str
    title: str
    detail: str
    area: str = "Core Scope"
    area_id: str | None = None
    quotes: list[str] = Field(default_factory=list)


class RawUnclearItem(BaseModel):
    id: str
    title: str
    why_unclear: str
    area: str = "Core Scope"
    area_id: str | None = None
    brief_field: BriefFieldKey | None = None
    quotes: list[str] = Field(default_factory=list)
    suggested_options: list[DecisionOption] = Field(default_factory=list)

    @field_validator("brief_field", mode="before")
    @classmethod
    def normalize_brief_field_key(cls, value: object) -> BriefFieldKey | None:
        return _coerce_brief_field_key(value)

    @field_validator("suggested_options", mode="before")
    @classmethod
    def coerce_options(cls, value: object) -> list[DecisionOption]:
        return _coerce_suggested_options(value)


class RawMissingDecision(BaseModel):
    id: str
    area: str
    area_id: str | None = None
    brief_field: BriefFieldKey | None = None
    title: str
    impact: str
    suggested_options: list[DecisionOption] = Field(default_factory=list)

    @field_validator("brief_field", mode="before")
    @classmethod
    def normalize_brief_field_key(cls, value: object) -> BriefFieldKey | None:
        return _coerce_brief_field_key(value)

    @field_validator("suggested_options", mode="before")
    @classmethod
    def coerce_options(cls, value: object) -> list[DecisionOption]:
        return _coerce_suggested_options(value)


class RawConflictItem(BaseModel):
    id: str
    summary: str
    quote_a: str
    quote_b: str
    resolution_question: str
    area_id: str | None = None
    brief_field: BriefFieldKey | None = None
    suggested_options: list[DecisionOption] = Field(default_factory=list)

    @field_validator("brief_field", mode="before")
    @classmethod
    def normalize_brief_field_key(cls, value: object) -> BriefFieldKey | None:
        return _coerce_brief_field_key(value)

    @field_validator("suggested_options", mode="before")
    @classmethod
    def coerce_options(cls, value: object) -> list[DecisionOption]:
        return _coerce_suggested_options(value)


class RawDeliverableItem(BaseModel):
    id: str
    title: str
    description: str
    status: DeliverableStatus
    blocked_by_id: str | None = None


class RawClientQuestion(BaseModel):
    id: str
    priority: QuestionPriority
    area: str = "Core Scope"
    question: str
    why_it_matters: str
    linked_gap_id: str | None = None


class DraftBrief(BaseModel):
    summary: str
    target_users: str = TO_BE_CONFIRMED
    deliverables_and_pages: str = TO_BE_CONFIRMED
    core_features: str = TO_BE_CONFIRMED
    constraints_and_exclusions: str = TO_BE_CONFIRMED
    timeline_deadline: str = TO_BE_CONFIRMED
    content_and_responsibilities: str = TO_BE_CONFIRMED
    confirmed_scope_bullets: list[str] = Field(default_factory=list)
    open_risks_note: str = ""

    @field_validator(
        "target_users",
        "deliverables_and_pages",
        "core_features",
        "constraints_and_exclusions",
        "content_and_responsibilities",
        mode="before",
    )
    @classmethod
    def normalize_brief_strings(cls, value: object) -> str:
        return _normalize_brief_field(value, is_timeline=False)

    @field_validator("timeline_deadline", mode="before")
    @classmethod
    def normalize_timeline_field(cls, value: object) -> str:
        return _normalize_brief_field(value, is_timeline=True)


class LLMExtractionResult(BaseModel):
    """Structured JSON returned by the LLM before deterministic verification."""

    decision_areas: list[RawDecisionArea] = Field(default_factory=list)
    confirmed_items: list[RawConfirmedItem] = Field(default_factory=list)
    unclear_items: list[RawUnclearItem] = Field(default_factory=list)
    missing_decisions: list[RawMissingDecision] = Field(default_factory=list)
    conflicts: list[RawConflictItem] = Field(default_factory=list)
    deliverables: list[RawDeliverableItem] = Field(default_factory=list)
    client_questions: list[RawClientQuestion] = Field(default_factory=list)
    draft_brief: DraftBrief


# ---------------------------------------------------------------------------
# Verified API Response Models
# ---------------------------------------------------------------------------


class QuoteSpan(BaseModel):
    quote: str
    start: int
    end: int


class HighlightSegment(BaseModel):
    text: str
    start: int
    end: int
    kind: HighlightKind
    item_ids: list[str] = Field(default_factory=list)


class DecisionArea(BaseModel):
    id: str
    name: str
    status: DecisionAreaStatus
    summary: str


class ConfirmedItem(BaseModel):
    id: str
    title: str
    detail: str
    area: str
    area_id: str | None = None
    spans: list[QuoteSpan] = Field(default_factory=list)


class UnclearItem(BaseModel):
    id: str
    title: str
    why_unclear: str
    area: str
    area_id: str | None = None
    brief_field: BriefFieldKey | None = None
    spans: list[QuoteSpan] = Field(default_factory=list)
    downgraded_from_confirmed: bool = False
    suggested_options: list[DecisionOption] = Field(default_factory=list)


class MissingDecision(BaseModel):
    id: str
    area: str
    area_id: str | None = None
    brief_field: BriefFieldKey | None = None
    title: str
    impact: str
    suggested_options: list[DecisionOption] = Field(default_factory=list)


class ConflictItem(BaseModel):
    id: str
    summary: str
    span_a: QuoteSpan
    span_b: QuoteSpan
    resolution_question: str
    area_id: str | None = None
    brief_field: BriefFieldKey | None = None
    suggested_options: list[DecisionOption] = Field(default_factory=list)


class DeliverableItem(BaseModel):
    id: str
    title: str
    description: str
    status: DeliverableStatus
    blocked_by_id: str | None = None
    blocked_by_label: str | None = None


class ClientQuestion(BaseModel):
    id: str
    priority: QuestionPriority
    area: str
    question: str
    why_it_matters: str
    linked_gap_id: str | None = None


class SpecificationCoverage(BaseModel):
    covered_areas: int
    total_areas: int
    open_blockers: int


class VerificationLog(BaseModel):
    provider: str
    model: str
    latency_ms: int
    used_fallback: bool = False
    repair_attempted: bool = False
    total_quotes_proposed: int
    verified_quotes_count: int
    rejected_quotes: list[str] = Field(default_factory=list)
    downgraded_items_count: int = 0
    dropped_conflicts_count: int = 0
    ungrounded_brief_fields: list[str] = Field(default_factory=list)
    checks_passed: list[str] = Field(default_factory=list)


class AnalyzeResponse(BaseModel):
    source_text: str
    specification_coverage: SpecificationCoverage
    decision_areas: list[DecisionArea]
    confirmed_items: list[ConfirmedItem]
    unclear_items: list[UnclearItem]
    missing_decisions: list[MissingDecision]
    conflicts: list[ConflictItem]
    deliverables: list[DeliverableItem]
    client_questions: list[ClientQuestion]
    draft_brief: DraftBrief
    highlight_segments: list[HighlightSegment]
    verification_log: VerificationLog
