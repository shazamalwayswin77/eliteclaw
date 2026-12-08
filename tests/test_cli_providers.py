"""Unit tests for headless CLI providers (`agy_cli` and `opencode`)."""

from __future__ import annotations

import json
import pytest

from backend.cli_providers import (
    CLIProviderError,
    _extract_agy_envelope_text,
    _extract_opencode_text,
    agy_pool,
    is_agy_cli_enabled,
    is_opencode_enabled,
)
from backend.llm_client import LLMProviderError, extract_brief_components, get_configured_providers


def _sample_extraction_dict() -> dict:
    return {
        "decision_areas": [
            {
                "id": "area_1",
                "name": "Core Features",
                "status": "COVERED",
                "summary": "Notes and tasks for students.",
            },
            {
                "id": "area_2",
                "name": "Platform",
                "status": "MISSING",
                "summary": "Platform unstated.",
            },
        ],
        "confirmed_items": [
            {
                "id": "conf_1",
                "title": "Notes and tasks",
                "detail": "Users create notes and manage tasks.",
                "area": "Core Features",
                "area_id": "area_1",
                "quotes": ["create notes and manage tasks"],
            }
        ],
        "unclear_items": [],
        "missing_decisions": [
            {
                "id": "miss_1",
                "area": "Platform",
                "area_id": "area_2",
                "title": "Target platform",
                "impact": "Defines frontend stack.",
            }
        ],
        "conflicts": [],
        "deliverables": [],
        "client_questions": [],
        "draft_brief": {
            "summary": "Study app for notes and tasks.",
            "target_users": "College students",
            "confirmed_scope_bullets": ["Create notes and manage tasks"],
            "open_risks_note": "Platform unstated.",
        },
    }


def test_cli_providers_disabled_on_vercel(monkeypatch) -> None:
    monkeypatch.setenv("ENABLE_AGY_CLI", "true")
    monkeypatch.setenv("ENABLE_OPENCODE_CLI", "true")
    monkeypatch.setenv("VERCEL", "1")

    assert is_agy_cli_enabled() is False
    assert is_opencode_enabled() is False


def test_configured_providers_supports_opencode_and_agy_cli(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("PRIMARY_PROVIDER", "opencode")
    monkeypatch.setenv("PRIMARY_MODEL", "opencode/nemotron-3.5-lightning-free")
    monkeypatch.setenv("ENABLE_OPENCODE_CLI", "true")
    monkeypatch.setenv("FALLBACK_PROVIDER", "agy_cli")
    monkeypatch.setenv("FALLBACK_MODEL", "gemini-4-hydrogen-low")
    monkeypatch.setenv("ENABLE_AGY_CLI", "true")

    providers = get_configured_providers()
    assert [(p.name, p.model) for p in providers] == [
        ("opencode", "opencode/nemotron-3.5-lightning-free"),
        ("agy_cli", "gemini-4-hydrogen-low"),
    ]


def test_extract_agy_envelope_prefers_structured_output() -> None:
    sample = _sample_extraction_dict()
    envelope = {
        "status": "SUCCESS",
        "response": "ignored",
        "structured_output": sample,
    }
    parsed = json.loads(_extract_agy_envelope_text(envelope))
    assert parsed["confirmed_items"][0]["id"] == "conf_1"


def test_extract_agy_envelope_raises_on_error_status() -> None:
    with pytest.raises(CLIProviderError, match="ERROR"):
        _extract_agy_envelope_text({"status": "ERROR", "error": "invalid model"})


def test_extract_opencode_text_reassembles_ndjson_chunks() -> None:
    payload_str = json.dumps(_sample_extraction_dict())
    mid = len(payload_str) // 2
    ndjson = "\n".join(
        [
            json.dumps({"type": "step_start", "sessionID": "ses_123"}),
            json.dumps({"type": "text", "part": {"text": "```json\n" + payload_str[:mid]}}),
            json.dumps({"type": "text", "part": {"text": payload_str[mid:] + "\n```"}}),
            json.dumps({"type": "step_finish", "reason": "stop"}),
        ]
    )
    extracted = _extract_opencode_text(ndjson)
    assert "```json" in extracted
    assert "create notes and manage tasks" in extracted


def test_extract_opencode_text_raises_on_error_event() -> None:
    ndjson = json.dumps({"type": "error", "error": "rate limit exceeded"})
    with pytest.raises(CLIProviderError, match="rate limit"):
        _extract_opencode_text(ndjson)


@pytest.mark.asyncio
async def test_opencode_oneshot_end_to_end_and_fenced_json(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("PRIMARY_PROVIDER", "opencode")
    monkeypatch.setenv("ENABLE_OPENCODE_CLI", "true")
    monkeypatch.setenv("OPENCODE_SERVER_URL", "http://127.0.0.1:4096")
    monkeypatch.setenv("ENABLE_AGY_CLI", "false")
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "false")
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    captured_cmd: list[str] = []

    async def fake_run(cmd, cwd, timeout_seconds, extra_env=None):
        captured_cmd.extend(cmd)
        ndjson = json.dumps(
            {
                "type": "text",
                "part": {"text": "```json\n" + json.dumps(_sample_extraction_dict()) + "\n```"},
            }
        )
        return 0, ndjson, ""

    monkeypatch.setattr("backend.cli_providers._run_subprocess_capture", fake_run)
    meta = await extract_brief_components("App to create notes and manage tasks.")

    assert meta.provider == "opencode"
    assert meta.used_fallback is False
    assert "--server" in captured_cmd
    assert "http://127.0.0.1:4096" in captured_cmd
    assert "--archived" in captured_cmd
    assert meta.extraction.confirmed_items[0].quotes == ["create notes and manage tasks"]


@pytest.mark.asyncio
async def test_agy_cli_oneshot_uses_json_schema_and_recovers_on_failover(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("PRIMARY_PROVIDER", "opencode")
    monkeypatch.setenv("ENABLE_OPENCODE_CLI", "true")
    monkeypatch.setenv("FALLBACK_PROVIDER", "agy_cli")
    monkeypatch.setenv("ENABLE_AGY_CLI", "true")
    monkeypatch.setenv("AGY_CLI_MODE", "oneshot")
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "false")
    monkeypatch.delenv("OPENCODE_BIN", raising=False)
    monkeypatch.delenv("AGY_BIN", raising=False)

    seen_bins: list[str] = []

    async def fake_run(cmd, cwd, timeout_seconds, extra_env=None):
        seen_bins.append(cmd[0])
        if cmd[0].endswith("opencode"):
            return 1, "", "opencode rate limited"
        assert "--json-schema" in cmd
        assert "--disable-slash-commands" in cmd
        envelope = {
            "status": "SUCCESS",
            "structured_output": _sample_extraction_dict(),
        }
        return 0, json.dumps(envelope), ""

    monkeypatch.setattr("backend.cli_providers._run_subprocess_capture", fake_run)
    meta = await extract_brief_components("App to create notes and manage tasks.")

    assert seen_bins == ["opencode", "agy"]
    assert meta.provider == "agy_cli"
    assert meta.used_fallback is True
    assert meta.extraction.confirmed_items[0].id == "conf_1"


@pytest.mark.asyncio
async def test_agy_pool_recycles_after_max_turns(monkeypatch) -> None:
    sample_json = _sample_extraction_dict()

    class FakeStdin:
        def __init__(self) -> None:
            self.closed = False
            self.lines: list[bytes] = []

        def write(self, data: bytes) -> None:
            self.lines.append(data)

        async def drain(self) -> None:
            return None

        def is_closing(self) -> bool:
            return self.closed

        def close(self) -> None:
            self.closed = True

    class FakeStdout:
        def __init__(self) -> None:
            self.count = 0

        async def readline(self) -> bytes:
            self.count += 1
            event = {
                "event": "result",
                "result": {"status": "SUCCESS", "structured_output": sample_json},
            }
            return (json.dumps(event) + "\n").encode("utf-8")

    class FakeProc:
        def __init__(self) -> None:
            self.stdin = FakeStdin()
            self.stdout = FakeStdout()
            self.returncode = None

        async def wait(self) -> int:
            self.returncode = 0
            return 0

        def kill(self) -> None:
            self.returncode = -9

    spawned: list[FakeProc] = []

    async def fake_spawn(*_args, **_kwargs):
        proc = FakeProc()
        spawned.append(proc)
        return type("W", (), {"proc": proc, "turns_used": 0})()

    pool = agy_pool
    old_max = pool._max_turns
    pool._max_turns = 2
    pool._worker = None
    monkeypatch.setattr(pool, "_spawn_worker", fake_spawn)

    try:
        for _ in range(3):
            out = await pool.ask("test", "default", "low", 10.0)
            assert "create notes and manage tasks" in out
        # 2 turns on worker 1, then recycled to worker 2 on turn 3
        assert len(spawned) == 2
        assert spawned[0].stdin.closed is True
    finally:
        await pool._close_worker()
        pool._max_turns = old_max


@pytest.mark.asyncio
async def test_cli_failure_raises_honest_provider_error(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("PRIMARY_PROVIDER", "agy_cli")
    monkeypatch.setenv("ENABLE_AGY_CLI", "true")
    monkeypatch.setenv("AGY_CLI_MODE", "oneshot")
    monkeypatch.setenv("ENABLE_OPENCODE_CLI", "false")
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "false")
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    async def fake_run(*_args, **_kwargs):
        raise CLIProviderError("agy binary missing")

    monkeypatch.setattr("backend.cli_providers._run_subprocess_capture", fake_run)
    with pytest.raises(LLMProviderError):
        await extract_brief_components("App to create notes and manage tasks.")


@pytest.mark.asyncio
async def test_run_subprocess_and_pool_pipe_safety_and_opencode_default(monkeypatch) -> None:
    import asyncio
    from backend import cli_providers

    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.setenv("PRIMARY_PROVIDER", "opencode")
    monkeypatch.delenv("PRIMARY_MODEL", raising=False)
    monkeypatch.delenv("OPENCODE_MODEL", raising=False)
    monkeypatch.setenv("ENABLE_OPENCODE_CLI", "true")
    monkeypatch.setenv("ENABLE_AGY_CLI", "false")

    providers = get_configured_providers()
    assert providers[0].name == "opencode"
    assert providers[0].model == "opencode/muse-ember-1.1-free"

    captured_kwargs: list[dict] = []

    class DummyProc:
        def __init__(self) -> None:
            self.returncode = 0

        async def communicate(self):
            return b'{"type":"text","part":{"text":"{}"}}', b""

        def kill(self) -> None:
            self.returncode = -9

        async def wait(self) -> int:
            return 0

    async def fake_exec(*cmd, **kwargs):
        captured_kwargs.append({"cmd": list(cmd), **kwargs})
        return DummyProc()

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_exec)
    await cli_providers.call_opencode_cli("prompt", "opencode/muse-ember-1.1-free", 10.0)

    assert captured_kwargs[0]["stdin"] == asyncio.subprocess.DEVNULL
    assert "--auto" in captured_kwargs[0]["cmd"]

    pool_kwargs: list[dict] = []

    async def fake_pool_exec(*cmd, **kwargs):
        pool_kwargs.append({"cmd": list(cmd), **kwargs})
        return DummyProc()

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_pool_exec)
    await cli_providers.agy_pool._spawn_worker("default", "low", cli_providers._SCHEMA_PATH)
    assert pool_kwargs[0]["stderr"] == asyncio.subprocess.DEVNULL



@pytest.mark.asyncio
async def test_warm_agy_pool_runs_only_for_agy_primary(monkeypatch) -> None:
    from backend import cli_providers

    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)
    monkeypatch.setenv("ENABLE_AGY_CLI", "true")
    monkeypatch.setenv("AGY_CLI_MODE", "pool")

    spawned: list[str] = []

    async def fake_spawn(model: str, effort: str, schema_path):
        spawned.append(f"{model}:{effort}")
        return type("W", (), {"proc": type("P", (), {"returncode": None})(), "turns_used": 0})()

    monkeypatch.setattr(cli_providers.agy_pool, "_spawn_worker", fake_spawn)
    cli_providers.agy_pool._worker = None

    monkeypatch.setenv("PRIMARY_PROVIDER", "opencode")
    await cli_providers.agy_pool.warm_if_primary()
    assert spawned == []

    monkeypatch.setenv("PRIMARY_PROVIDER", "agy_cli")
    monkeypatch.setenv("AGY_MODEL", "gemini-4-hydrogen-low")
    await cli_providers.agy_pool.warm_if_primary()
    assert spawned == ["gemini-4-hydrogen-low:low"]
    cli_providers.agy_pool._worker = None
