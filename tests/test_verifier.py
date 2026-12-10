"""Unit tests for the Deterministic Quote-Verification Gate, no double-tagging, and span flattening."""

from backend.schemas import (
    DraftBrief,
    LLMExtractionResult,
    RawConfirmedItem,
    RawConflictItem,
    RawUnclearItem,
)
from backend.verifier import (
    _SpanRecord,
    build_highlight_segments,
    verify_extraction,
    verify_quote_span,
)


SAMPLE_SOURCE = (
    "I want a study app for college students. Users can create notes, manage tasks "
    "and get reminders. It should be completely offline-only with real-time cloud sync "
    "across devices and be simple to use."
)


def test_exact_quote_span_matches_verbatim() -> None:
    span = verify_quote_span(SAMPLE_SOURCE, "create notes, manage tasks")
    assert span is not None
    assert span.quote == "create notes, manage tasks"
    assert SAMPLE_SOURCE[span.start : span.end] == "create notes, manage tasks"


def test_rejects_paraphrased_and_ellipsis_quotes() -> None:
    assert verify_quote_span(SAMPLE_SOURCE, "college kids study planner") is None
    assert verify_quote_span(SAMPLE_SOURCE, "create notes ... reminders") is None
    assert verify_quote_span(SAMPLE_SOURCE, "built with React Native") is None


def test_normalizes_smart_quotes_and_whitespace_with_exact_source_slice() -> None:
    src = "Build a  “student-only”\n  portal for campus."
    span = verify_quote_span(src, '"student-only" portal')
    assert span is not None
    assert src[span.start : span.end] == "“student-only”\n  portal"


def test_downgrades_confirmed_item_with_only_hallucinated_quotes() -> None:
    extraction = LLMExtractionResult(
        decision_areas=[],
        confirmed_items=[
            RawConfirmedItem(
                id="conf_real",
                title="Notes & tasks",
                detail="Supports notes and tasks",
                area="Core Features",
                quotes=["create notes, manage tasks"],
            ),
            RawConfirmedItem(
                id="conf_fake",
                title="Stripe billing",
                detail="Monthly Stripe billing required",
                area="Monetization",
                quotes=["monthly Stripe subscription checkout"],
            ),
        ],
        unclear_items=[],
        missing_decisions=[],
        conflicts=[],
        deliverables=[],
        client_questions=[],
        draft_brief=DraftBrief(
            summary="Study app",
            target_users="College students",
            confirmed_scope_bullets=["Notes"],
        ),
    )

    outcome = verify_extraction(SAMPLE_SOURCE, extraction)
    assert len(outcome.confirmed_items) == 1
    assert outcome.confirmed_items[0].id == "conf_real"

    assert len(outcome.unclear_items) == 1
    downgraded = outcome.unclear_items[0]
    assert downgraded.id == "conf_fake"
    assert downgraded.downgraded_from_confirmed is True
    assert downgraded.spans == []

    assert outcome.downgraded_items_count == 1
    assert "monthly Stripe subscription checkout" in outcome.rejected_quotes


def test_no_double_tagging_exact_same_span_across_confirmed_and_unclear() -> None:
    src = "Build me a personal Chrome extension just for me to highlight prices."
    extraction = LLMExtractionResult(
        decision_areas=[],
        confirmed_items=[
            RawConfirmedItem(
                id="conf_1",
                title="Price highlighter Chrome extension",
                detail="Builds a Chrome extension to highlight prices for personal use.",
                area="Core Function",
                quotes=["personal Chrome extension just for me"],
            )
        ],
        unclear_items=[
            RawUnclearItem(
                id="unc_dup",
                title="Target sites missing",
                why_unclear="Which shopping sites should it trigger on?",
                area="Target Browser & Sites",
                # LLM wrongly reused the exact confirmed phrase
                quotes=["personal Chrome extension just for me"],
            )
        ],
        missing_decisions=[],
        conflicts=[],
        deliverables=[],
        client_questions=[],
        draft_brief=DraftBrief(summary="Extension", target_users="Personal use"),
    )

    outcome = verify_extraction(src, extraction)
    assert len(outcome.confirmed_items) == 1
    assert outcome.confirmed_items[0].spans[0].quote == "personal Chrome extension just for me"

    # Never double-tagged in unclear_items; promoted cleanly to missing_decisions without amber highlight
    assert outcome.unclear_items == []
    assert outcome.deduped_unclear_spans_count == 1
    assert len(outcome.promoted_missing_decisions) == 1
    assert outcome.promoted_missing_decisions[0].id == "unc_dup"

    # Highlight segments show green CONFIRMED, zero UNCLEAR spans
    assert any(s.kind == "CONFIRMED" for s in outcome.highlight_segments)
    assert not any(s.kind == "UNCLEAR" for s in outcome.highlight_segments)


def test_drops_unverified_conflict_and_keeps_verified_conflict() -> None:
    extraction = LLMExtractionResult(
        decision_areas=[],
        confirmed_items=[],
        unclear_items=[],
        missing_decisions=[],
        conflicts=[
            RawConflictItem(
                id="c_real",
                summary="Offline-only clashes with cloud sync.",
                quote_a="completely offline-only",
                quote_b="real-time cloud sync across devices",
                resolution_question="Should it support offline cache + sync, or strictly no internet?",
            ),
            RawConflictItem(
                id="c_fake",
                summary="Invented pricing conflict",
                quote_a="completely offline-only",
                quote_b="enterprise SSO billing",
                resolution_question="Fake question",
            ),
        ],
        deliverables=[],
        client_questions=[],
        draft_brief=DraftBrief(summary="Study app", target_users="College students"),
    )

    outcome = verify_extraction(SAMPLE_SOURCE, extraction)
    assert len(outcome.conflicts) == 1
    assert outcome.conflicts[0].id == "c_real"
    assert outcome.dropped_conflicts_count == 1
    assert "enterprise SSO billing" in outcome.rejected_quotes


def test_overlapping_highlight_segments_precedence_and_lossless_text() -> None:
    src = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJ"
    segments = build_highlight_segments(
        src,
        [
            _SpanRecord(start=10, end=40, kind="CONFIRMED", item_id="conf_1"),
            _SpanRecord(start=20, end=35, kind="UNCLEAR", item_id="unc_1"),
            _SpanRecord(start=25, end=30, kind="CONFLICT", item_id="c_1"),
        ],
    )

    assert "".join(seg.text for seg in segments) == src
    for prev, curr in zip(segments, segments[1:]):
        assert prev.end == curr.start
        assert prev.start < prev.end

    kinds_by_range = {(s.start, s.end): s.kind for s in segments}
    assert kinds_by_range[(0, 10)] == "PLAIN"
    assert kinds_by_range[(10, 20)] == "CONFIRMED"
    assert kinds_by_range[(20, 25)] == "UNCLEAR"
    assert kinds_by_range[(25, 30)] == "CONFLICT"
    assert kinds_by_range[(30, 35)] == "UNCLEAR"
    assert kinds_by_range[(35, 40)] == "CONFIRMED"
    assert kinds_by_range[(40, len(src))] == "PLAIN"

    conflict_seg = next(s for s in segments if s.start == 25 and s.end == 30)
    assert conflict_seg.item_ids == ["c_1", "unc_1", "conf_1"]



def test_downgrades_purely_vague_confirmed_quote_to_unclear() -> None:
    src = "Build a modern website quickly"
    extraction = LLMExtractionResult(
        decision_areas=[],
        confirmed_items=[
            RawConfirmedItem(
                id="conf_real",
                title="Website deliverable",
                detail="Deliverable is a website",
                area="Scope",
                quotes=["website"],
            ),
            RawConfirmedItem(
                id="conf_vague",
                title="Modern look",
                detail="Must look modern",
                area="Design",
                quotes=["modern"],
            ),
        ],
        unclear_items=[],
        missing_decisions=[],
        conflicts=[],
        deliverables=[],
        client_questions=[],
        draft_brief=DraftBrief(summary="Build a website"),
    )

    outcome = verify_extraction(src, extraction)
    assert [c.id for c in outcome.confirmed_items] == ["conf_real"]
    assert outcome.downgraded_items_count == 1
    assert any(
        u.id == "conf_vague" and u.downgraded_from_confirmed and u.spans[0].quote == "modern"
        for u in outcome.unclear_items
    )
    seg_by_text = {seg.text: seg.kind for seg in outcome.highlight_segments}
    assert seg_by_text["website"] == "CONFIRMED"
    assert seg_by_text["modern"] == "UNCLEAR"
