"""Strict Pydantic schemas for domain-agnostic BriefReady extraction and verification."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field, field_validator


DecisionAreaStatus = Literal["COVERED", "UNCLEAR", "MISSING"]
DeliverableStatus = Literal["CONFIRMED_SCOPE", "BLOCKED"]
QuestionPriority = Literal["P0", "P1", "P2"]
HighlightKind = Literal["PLAIN", "CONFIRMED", "UNCLEAR", "CONFLICT"]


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
    quotes: list[str] = Field(default_factory=list)


class RawMissingDecision(BaseModel):
    id: str
    area: str
    area_id: str | None = None
    title: str
    impact: str


class RawConflictItem(BaseModel):
    id: str
    summary: str
    quote_a: str
    quote_b: str
    resolution_question: str
    area_id: str | None = None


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
    target_users: str
    confirmed_scope_bullets: list[str] = Field(default_factory=list)
    open_risks_note: str = ""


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
    spans: list[QuoteSpan] = Field(default_factory=list)
    downgraded_from_confirmed: bool = False


class MissingDecision(BaseModel):
    id: str
    area: str
    area_id: str | None = None
    title: str
    impact: str


class ConflictItem(BaseModel):
    id: str
    summary: str
    span_a: QuoteSpan
    span_b: QuoteSpan
    resolution_question: str
    area_id: str | None = None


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
