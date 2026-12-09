"""FastAPI endpoint tests covering validation, provider failover, and honest error paths."""

from fastapi.testclient import TestClient

import pytest
from fastapi.testclient import TestClient

from api.index import app, reset_rate_limiter


@pytest.fixture(autouse=True)
def _clear_rate_limiter():
    reset_rate_limiter()
    yield
    reset_rate_limiter()
from backend.llm_client import ExtractionMeta, LLMConfigError, LLMProviderError
from backend.schemas import (
    DraftBrief,
    LLMExtractionResult,
    RawConfirmedItem,
    RawDecisionArea,
    RawMissingDecision,
)

client = TestClient(app)


def test_health_endpoint() -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert "providers_configured" in body


def test_rejects_empty_or_trivial_request_with_422() -> None:
    resp_empty = client.post("/api/analyze", json={"request_text": "   "})
    assert resp_empty.status_code == 422

    resp_trivial = client.post("/api/analyze", json={"request_text": "a"})
    assert resp_trivial.status_code == 422


def test_returns_503_when_no_api_keys_configured(monkeypatch) -> None:
    async def mock_extract(_text: str) -> ExtractionMeta:
        raise LLMConfigError("Missing API keys")

    monkeypatch.setattr("api.index.extract_brief_components", mock_extract)
    resp = client.post(
        "/api/analyze",
        json={"request_text": "Build an online quiz portal for high school biology teachers."},
    )
    assert resp.status_code == 503


def test_returns_502_honest_failure_without_fabricated_brief(monkeypatch) -> None:
    async def mock_extract(_text: str) -> ExtractionMeta:
        raise LLMProviderError("Primary and fallback timed out")

    monkeypatch.setattr("api.index.extract_brief_components", mock_extract)
    resp = client.post(
        "/api/analyze",
        json={"request_text": "Build an online quiz portal for high school biology teachers."},
    )
    assert resp.status_code == 502
    body = resp.json()
    assert "No brief was fabricated" in body["detail"]


def test_analyze_happy_path_returns_verified_spans_and_dynamic_areas(monkeypatch) -> None:
    req_text = "I want a study app for college students to create notes and manage tasks."

    async def mock_extract(_text: str) -> ExtractionMeta:
        extraction = LLMExtractionResult(
            decision_areas=[
                RawDecisionArea(
                    id="area_1",
                    name="Core Features",
                    status="COVERED",
                    summary="Note creation and task tracking for college students.",
                ),
                RawDecisionArea(
                    id="area_2",
                    name="Platform & Storage",
                    status="MISSING",
                    summary="Target platform and where data lives.",
                ),
            ],
            confirmed_items=[
                RawConfirmedItem(
                    id="conf_1",
                    title="Notes and task tracking",
                    detail="Core note creation and task management features.",
                    area="Core Features",
                    area_id="area_1",
                    quotes=["create notes and manage tasks"],
                )
            ],
            unclear_items=[],
            missing_decisions=[
                RawMissingDecision(
                    id="miss_1",
                    area="Platform & Storage",
                    area_id="area_2",
                    title="Target platform and local vs cloud storage",
                    impact="Need to know web vs mobile and whether notes sync.",
                )
            ],
            conflicts=[],
            deliverables=[],
            client_questions=[],
            draft_brief=DraftBrief(
                summary="A study app for college students to create notes and manage tasks.",
                target_users="College students",
                confirmed_scope_bullets=["Create notes", "Manage tasks"],
                open_risks_note="Platform and storage location remain unspecified.",
            ),
        )
        return ExtractionMeta(
            extraction=extraction,
            provider="openrouter",
            model="nvidia/nemotron-3.5-lightning:free",
            latency_ms=910,
            used_fallback=True,
            repair_attempted=False,
        )

    monkeypatch.setattr("api.index.extract_brief_components", mock_extract)
    resp = client.post("/api/analyze", json={"request_text": req_text})
    assert resp.status_code == 200
    body = resp.json()

    assert body["source_text"] == req_text
    assert "".join(s["text"] for s in body["highlight_segments"]) == req_text
    assert body["verification_log"]["used_fallback"] is True
    assert body["verification_log"]["verified_quotes_count"] == 1
    assert body["specification_coverage"] == {
        "covered_areas": 1,
        "total_areas": 2,
        "open_blockers": 1,
    }


def test_cors_allows_github_pages_origin() -> None:
    resp = client.options(
        "/api/analyze",
        headers={
            "Origin": "https://shazamalwayswin77.github.io",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert resp.status_code == 200
    assert (
        resp.headers.get("access-control-allow-origin")
        == "https://shazamalwayswin77.github.io"
    )


def test_offline_rule_based_scan_never_fabricates_scope() -> None:
    src = "Build a modern website quickly"
    resp = client.post("/api/analyze/offline", json={"request_text": src})
    assert resp.status_code == 200
    body = resp.json()
    assert body["verification_log"]["provider"] == "deterministic_offline"
    assert body["verification_log"]["used_fallback"] is True
    assert body["draft_brief"]["timeline_deadline"] == "To be confirmed"
    assert body["draft_brief"]["deliverables_and_pages"] == "To be confirmed"
    quotes = [u["spans"][0]["quote"] for u in body["unclear_items"] if u["spans"]]
    assert "modern" in quotes
    assert "quickly" in quotes
    assert len(body["deliverables"]) == 3


def test_per_ip_rate_limit_returns_429(monkeypatch) -> None:
    monkeypatch.setenv("ANALYZE_RATE_LIMIT_PER_MIN", "2")
    headers = {"X-Forwarded-For": "203.0.113.55"}
    for _ in range(2):
        ok = client.post(
            "/api/analyze/offline",
            json={"request_text": "Build a modern website quickly"},
            headers=headers,
        )
        assert ok.status_code == 200

    blocked = client.post(
        "/api/analyze/offline",
        json={"request_text": "Build a modern website quickly"},
        headers=headers,
    )
    assert blocked.status_code == 429
    assert blocked.headers.get("retry-after") == "60"
