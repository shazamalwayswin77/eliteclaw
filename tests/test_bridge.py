"""Unit & API tests for the local zero-polling Antigravity IDE bridge."""

from __future__ import annotations

import asyncio
import json
from fastapi.testclient import TestClient
import pytest

from api.index import app
from backend.bridge import BRIDGE_OUT_DIR, BridgeUnavailableError, bridge_hub, is_local_bridge_enabled
from backend.llm_client import LLMProviderError, extract_brief_components, get_configured_providers

client = TestClient(app)


def _sample_extraction_dict() -> dict:
    return {
        "decision_areas": [
            {
                "id": "area_1",
                "name": "Core Features",
                "status": "COVERED",
                "summary": "Note taking and task management.",
            },
            {
                "id": "area_2",
                "name": "Target Platform",
                "status": "MISSING",
                "summary": "Platform not specified.",
            },
        ],
        "confirmed_items": [
            {
                "id": "conf_1",
                "title": "Notes and tasks",
                "detail": "Supports creating notes and managing tasks.",
                "area": "Core Features",
                "area_id": "area_1",
                "quotes": ["create notes and manage tasks"],
            }
        ],
        "unclear_items": [],
        "missing_decisions": [
            {
                "id": "miss_1",
                "area": "Target Platform",
                "area_id": "area_2",
                "title": "Web vs mobile target",
                "impact": "Defines frontend framework and storage.",
            }
        ],
        "conflicts": [],
        "deliverables": [],
        "client_questions": [],
        "draft_brief": {
            "summary": "Study app for notes and tasks.",
            "target_users": "College students",
            "confirmed_scope_bullets": ["Create notes and manage tasks"],
            "open_risks_note": "Target platform is unstated.",
        },
    }


def test_bridge_strictly_disabled_on_vercel(monkeypatch) -> None:
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "true")
    monkeypatch.setenv("PRIMARY_PROVIDER", "antigravity")
    monkeypatch.setenv("VERCEL", "1")

    assert is_local_bridge_enabled() is False
    resp = client.get("/api/bridge/wait")
    assert resp.status_code == 404


def test_bridge_disabled_when_flag_false(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "false")
    monkeypatch.setenv("PRIMARY_PROVIDER", "antigravity")

    assert is_local_bridge_enabled() is False
    assert get_configured_providers() == []


@pytest.mark.asyncio
async def test_bridge_resolves_via_submit_endpoint_path(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "true")
    monkeypatch.setenv("PRIMARY_PROVIDER", "antigravity")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    async def fake_worker() -> None:
        job = await bridge_hub.wait_for_job(timeout_seconds=5.0)
        assert job["status"] == "job"
        assert "create notes and manage tasks" in job["request_text"]
        assert bridge_hub.submit_result(job["job_id"], _sample_extraction_dict()) is True

    worker_task = asyncio.create_task(fake_worker())
    meta = await extract_brief_components(
        "Build a study app for college students to create notes and manage tasks."
    )
    await worker_task

    assert meta.provider == "antigravity"
    assert meta.used_fallback is False
    assert meta.repair_attempted is False
    assert meta.extraction.confirmed_items[0].quotes == ["create notes and manage tasks"]


@pytest.mark.asyncio
async def test_bridge_resolves_via_outbox_file_drop(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "true")
    monkeypatch.setenv("PRIMARY_PROVIDER", "antigravity")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    async def fake_file_worker() -> None:
        job = await bridge_hub.wait_for_job(timeout_seconds=5.0)
        assert job["status"] == "job"
        out_path = BRIDGE_OUT_DIR / f"{job['job_id']}.json"
        out_path.write_text(json.dumps(_sample_extraction_dict()), encoding="utf-8")

    worker_task = asyncio.create_task(fake_file_worker())
    meta = await extract_brief_components(
        "Build a study app for college students to create notes and manage tasks."
    )
    await worker_task

    assert meta.provider == "antigravity"
    assert meta.extraction.decision_areas[0].name == "Core Features"


@pytest.mark.asyncio
async def test_disconnected_waiter_exits_cleanly_without_stealing_jobs(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "true")
    monkeypatch.setenv("PRIMARY_PROVIDER", "antigravity")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    async def always_disconnected() -> bool:
        return True

    dead_res = await bridge_hub.wait_for_job(
        timeout_seconds=5.0,
        is_disconnected=always_disconnected,
    )
    assert dead_res["status"] == "disconnected"
    assert bridge_hub.status()["active_waiters"] == 0

    async def live_worker() -> None:
        job = await bridge_hub.wait_for_job(timeout_seconds=5.0)
        assert job["status"] == "job"
        bridge_hub.submit_result(job["job_id"], _sample_extraction_dict())

    worker_task = asyncio.create_task(live_worker())
    meta = await extract_brief_components(
        "Build a study app for college students to create notes and manage tasks."
    )
    await worker_task
    assert meta.provider == "antigravity"


@pytest.mark.asyncio
async def test_bridge_timeout_raises_provider_error_honestly(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "true")
    monkeypatch.setenv("PRIMARY_PROVIDER", "antigravity")
    monkeypatch.setenv("BRIDGE_TIMEOUT_SECONDS", "5")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    async def immediate_timeout(*_args, **_kwargs) -> str:
        raise BridgeUnavailableError("Timed out")

    monkeypatch.setattr(bridge_hub, "request_extraction", immediate_timeout)
    with pytest.raises(LLMProviderError):
        await extract_brief_components("Build a quick CLI stopwatch tool.")


def test_bridge_token_auth_guards_wait_and_submit(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "true")
    monkeypatch.setenv("BRIDGE_SECRET", "super-secret-token")

    assert client.get("/api/bridge/wait?timeout=1").status_code == 401
    assert (
        client.get(
            "/api/bridge/wait?timeout=1",
            headers={"X-Bridge-Token": "wrong-token"},
        ).status_code
        == 401
    )
    ok_wait = client.get(
        "/api/bridge/wait?timeout=1",
        headers={"X-Bridge-Token": "super-secret-token"},
    )
    assert ok_wait.status_code == 200
    assert ok_wait.json() == {"status": "idle"}

    bad_submit = client.post(
        "/api/bridge/submit",
        json={"job_id": "abc", "payload": {}},
    )
    assert bad_submit.status_code == 401


@pytest.mark.asyncio
async def test_smart_bridge_require_listener_auto_routes_to_backup_when_offline(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("PRIMARY_PROVIDER", "antigravity")
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "true")
    monkeypatch.setenv("BRIDGE_REQUIRE_LISTENER", "true")
    monkeypatch.setenv("FALLBACK_PROVIDER", "opencode")
    monkeypatch.setenv("ENABLE_OPENCODE_CLI", "true")
    monkeypatch.setenv("BACKUP_PROVIDER", "agy_cli")
    monkeypatch.setenv("ENABLE_AGY_CLI", "true")

    # Reset hub listener state cleanly for this loop
    bridge_hub._ensure_loop_state()
    bridge_hub._active_waiters = 0
    bridge_hub._last_waiter_seen = None

    offline_providers = get_configured_providers()
    assert [p.name for p in offline_providers] == ["opencode", "agy_cli"]

    with pytest.raises(BridgeUnavailableError):
        await bridge_hub.request_extraction("Test offline 0ms skip", timeout_seconds=10.0)

    # Simulate connected listener within active window -> antigravity becomes primary
    bridge_hub._active_waiters = 1
    try:
        online_providers = get_configured_providers()
        assert [p.name for p in online_providers] == ["antigravity", "opencode"]
    finally:
        bridge_hub._active_waiters = 0
        bridge_hub._last_waiter_seen = None


def test_listen_bridge_remote_headers_and_submit_helper(monkeypatch) -> None:
    import io
    import httpx
    from backend import listen_bridge

    wait_url, base = listen_bridge._resolve_wait_url("https://vps.example.com/", None)
    assert wait_url == "https://vps.example.com/api/bridge/wait"
    assert base == "https://vps.example.com"

    monkeypatch.setenv("BRIEFREADY_BRIDGE_TOKEN", "tok-999")
    assert listen_bridge._resolve_headers(None) == {"X-Bridge-Token": "tok-999"}

    posted: list[tuple[str, dict, dict]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        posted.append((str(request.url), dict(request.headers), json.loads(request.content.decode())))
        return httpx.Response(200, json={"status": "accepted", "job_id": "job42"})

    orig_client = httpx.Client
    monkeypatch.setattr(
        httpx,
        "Client",
        lambda *a, **kw: orig_client(*a, transport=httpx.MockTransport(handler), **kw),
    )
    monkeypatch.setattr("sys.stdin", io.StringIO(json.dumps(_sample_extraction_dict())))

    rc = listen_bridge._submit_job(
        "https://vps.example.com",
        "job42",
        None,
        {"X-Bridge-Token": "tok-999"},
    )
    assert rc == 0
    assert posted[0][0] == "https://vps.example.com/api/bridge/submit"
    assert posted[0][1]["x-bridge-token"] == "tok-999"
    assert posted[0][2]["job_id"] == "job42"
