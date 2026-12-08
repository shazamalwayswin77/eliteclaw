"""Unit tests for domain-agnostic dynamic decision areas, referential integrity, and coverage."""

from backend.auditor import build_verified_response
from backend.schemas import (
    DraftBrief,
    LLMExtractionResult,
    RawClientQuestion,
    RawConfirmedItem,
    RawConflictItem,
    RawDecisionArea,
    RawDeliverableItem,
    RawMissingDecision,
    RawUnclearItem,
)
from backend.verifier import verify_extraction


def test_personal_browser_extension_avoids_saas_bloat_and_derives_areas() -> None:
    src = (
        "Build a Chrome extension just for me that hides YouTube Shorts and "
        "shows a daily watch counter locally in the popup."
    )
    extraction = LLMExtractionResult(
        decision_areas=[
            RawDecisionArea(
                id="area_1",
                name="Core Function",
                status="COVERED",
                summary="Hides YouTube Shorts and tracks a daily counter.",
            ),
            RawDecisionArea(
                id="area_2",
                name="Target Browser & Sites",
                status="COVERED",
                summary="Targets Chrome on YouTube.",
            ),
            RawDecisionArea(
                id="area_3",
                name="Trigger & Counter Rules",
                status="MISSING",
                summary="How the daily timer resets and what counts as watch time.",
            ),
            RawDecisionArea(
                id="area_4",
                name="Local Storage & Permissions",
                status="COVERED",
                summary="Local popup storage only for personal use.",
            ),
        ],
        confirmed_items=[
            RawConfirmedItem(
                id="conf_1",
                title="Personal Chrome extension (no multi-user scope)",
                detail="Built strictly for personal use in Chrome.",
                area="Target Browser & Sites",
                area_id="area_2",
                quotes=["Chrome extension just for me"],
            ),
            RawConfirmedItem(
                id="conf_2",
                title="Hide Shorts & local popup counter",
                detail="Hides Shorts and displays daily watch counter locally.",
                area="Core Function",
                area_id="area_1",
                quotes=["hides YouTube Shorts", "shows a daily watch counter locally in the popup"],
            ),
        ],
        unclear_items=[],
        missing_decisions=[
            RawMissingDecision(
                id="miss_1",
                area="Trigger & Counter Rules",
                area_id="area_3",
                title="Watch-time definition and daily reset timezone",
                impact="Determines whether count tracks active tab video playback and when it resets.",
            )
        ],
        conflicts=[],
        deliverables=[
            RawDeliverableItem(
                id="del_1",
                title="YouTube Shorts DOM/CSS Filter",
                description="Hide Shorts shelves and redirects on YouTube.",
                status="CONFIRMED_SCOPE",
                blocked_by_id=None,
            ),
            RawDeliverableItem(
                id="del_2",
                title="Daily Watch Counter & Popup UI",
                description="Track watch time and render count in extension popup.",
                status="BLOCKED",
                blocked_by_id="miss_1",
            ),
        ],
        client_questions=[
            RawClientQuestion(
                id="q_1",
                priority="P0",
                area="Trigger & Counter Rules",
                question="Should the counter measure only active YouTube video playback and reset at midnight local time?",
                why_it_matters="Defines background timer logic and storage reset trigger.",
                linked_gap_id="miss_1",
            )
        ],
        draft_brief=DraftBrief(
            summary="Personal Chrome extension that hides YouTube Shorts and tracks daily local watch time.",
            target_users="Personal use only (single user)",
            confirmed_scope_bullets=[
                "Hide YouTube Shorts",
                "Local daily watch counter inside extension popup",
            ],
            open_risks_note="Confirm watch-time tracking criteria and daily reset rule.",
        ),
    )

    outcome = verify_extraction(src, extraction)
    resp = build_verified_response(
        source_text=src,
        extraction=extraction,
        outcome=outcome,
        provider="openrouter",
        model="nvidia/nemotron-3.5-lightning:free",
        latency_ms=4200,
        used_fallback=False,
        repair_attempted=False,
    )

    area_names = [a.name for a in resp.decision_areas]
    assert "PAYMENTS" not in area_names
    assert "SECURITY" not in area_names
    assert len(resp.decision_areas) == 4
    assert resp.unclear_items == []
    assert resp.conflicts == []
    assert resp.specification_coverage.covered_areas == 3
    assert resp.specification_coverage.total_areas == 4
    assert resp.specification_coverage.open_blockers == 1
    assert resp.deliverables[1].blocked_by_id == "miss_1"
    assert resp.client_questions[0].linked_gap_id == "miss_1"


def test_saas_request_derives_status_and_enforces_referential_integrity() -> None:
    src = (
        "Build a modern multi-vendor marketplace with Stripe subscriptions. "
        "It must work completely offline-only with real-time cloud sync across devices."
    )
    extraction = LLMExtractionResult(
        decision_areas=[
            RawDecisionArea(
                id="a1",
                name="Visual UX & Brand",
                status="COVERED",  # Wrongly marked COVERED by LLM despite unclear item
                summary="Marketplace styling",
            ),
            RawDecisionArea(
                id="a2",
                name="Accounts & Payments",
                status="COVERED",  # Wrongly marked COVERED despite missing decision
                summary="Vendor accounts and Stripe billing",
            ),
            RawDecisionArea(
                id="a3",
                name="Sync Architecture",
                status="COVERED",  # Wrongly marked COVERED despite conflict
                summary="Offline vs cloud behavior",
            ),
        ],
        confirmed_items=[
            RawConfirmedItem(
                id="conf_1",
                title="Stripe subscriptions",
                detail="Uses Stripe subscriptions.",
                area="Accounts & Payments",
                area_id="a2",
                quotes=["Stripe subscriptions"],
            )
        ],
        unclear_items=[
            RawUnclearItem(
                id="unc_1",
                title="Subjective 'modern' UX expectation",
                why_unclear="'modern' has no concrete layout or component references.",
                area="Visual UX & Brand",
                area_id="a1",
                quotes=["modern"],
            )
        ],
        missing_decisions=[
            RawMissingDecision(
                id="miss_1",
                area="Accounts & Payments",
                area_id="a2",
                title="Vendor payout split and refund policy",
                impact="Required to configure Stripe Connect vs standard subscriptions.",
            )
        ],
        conflicts=[
            RawConflictItem(
                id="c_1",
                summary="Offline-only clashes with real-time cloud sync.",
                quote_a="completely offline-only",
                quote_b="real-time cloud sync across devices",
                resolution_question="Should the app cache offline and sync online?",
                area_id="a3",
            )
        ],
        deliverables=[
            RawDeliverableItem(
                id="del_1",
                title="Stripe Billing",
                description="Subscription setup",
                status="BLOCKED",
                blocked_by_id="dangling_bad_id",
            )
        ],
        client_questions=[
            RawClientQuestion(
                id="q_p2",
                priority="P2",
                area="Visual UX & Brand",
                question="Do you have design inspiration links?",
                why_it_matters="Defines UI look.",
                linked_gap_id="missing_bad_id",
            ),
            RawClientQuestion(
                id="q_p0",
                priority="P0",
                area="Accounts & Payments",
                question="How are vendor payouts split?",
                why_it_matters="Determines Stripe architecture.",
                linked_gap_id="miss_1",
            ),
        ],
        draft_brief=DraftBrief(
            summary="Multi-vendor marketplace with Stripe subscriptions.",
            target_users="Vendors and buyers",
        ),
    )

    outcome = verify_extraction(src, extraction)
    resp = build_verified_response(
        source_text=src,
        extraction=extraction,
        outcome=outcome,
        provider="openrouter",
        model="nvidia/nemotron-3.5-lightning:free",
        latency_ms=1100,
        used_fallback=False,
        repair_attempted=False,
    )

    status_map = {a.id: a.status for a in resp.decision_areas}
    assert status_map["a1"] == "UNCLEAR"
    assert status_map["a2"] == "MISSING"
    assert status_map["a3"] == "UNCLEAR"

    assert resp.specification_coverage.covered_areas == 0
    assert resp.specification_coverage.total_areas == 3
    assert resp.specification_coverage.open_blockers == 3

    # Dangling deliverable blocker and dangling question link repaired to real IDs
    valid_gap_ids = {"unc_1", "miss_1", "c_1"}
    assert resp.deliverables[0].blocked_by_id in valid_gap_ids
    assert all(q.linked_gap_id in valid_gap_ids for q in resp.client_questions)
    assert [q.priority for q in resp.client_questions] == ["P0", "P2"]
