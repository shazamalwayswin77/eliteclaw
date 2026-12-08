"""Unit tests for the 2-provider LLM router (repair pass, failover, timeout cap)."""

import json
import pytest
import httpx

from backend.llm_client import (
    LLMConfigError,
    LLMProviderError,
    extract_brief_components,
    get_configured_providers,
)


def _valid_llm_json() -> str:
    return json.dumps(
        {
            "decision_areas": [
                {
                    "id": "area_1",
                    "name": "Core Function",
                    "status": "COVERED",
                    "summary": "Note taking support.",
                },
                {
                    "id": "area_2",
                    "name": "Target Platform",
                    "status": "MISSING",
                    "summary": "Platform not specified yet.",
                },
            ],
            "confirmed_items": [
                {
                    "id": "conf_1",
                    "title": "Notes app",
                    "detail": "Users create notes",
                    "area": "Core Function",
                    "area_id": "area_1",
                    "quotes": ["create notes"],
                }
            ],
            "unclear_items": [],
            "missing_decisions": [
                {
                    "id": "miss_1",
                    "area": "Target Platform",
                    "area_id": "area_2",
                    "title": "Target platform",
                    "impact": "Defines frontend stack.",
                }
            ],
            "conflicts": [],
            "deliverables": [],
            "client_questions": [],
            "draft_brief": {
                "summary": "Student notes app",
                "target_users": "Students",
                "confirmed_scope_bullets": ["Create notes"],
                "open_risks_note": "Platform unstated",
            },
        }
    )


def test_configured_providers_caps_at_two(monkeypatch) -> None:
    monkeypatch.setenv("PRIMARY_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-gem")
    monkeypatch.setenv("FALLBACK_PROVIDER", "groq")
    monkeypatch.setenv("GROQ_API_KEY", "fake-groq")
    monkeypatch.setenv("OPENROUTER_API_KEY", "fake-or")

    providers = get_configured_providers()
    assert len(providers) == 2
    assert [p.name for p in providers] == ["gemini", "groq"]


@pytest.mark.asyncio
async def test_raises_config_error_when_no_keys(monkeypatch) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    monkeypatch.delenv("PRIMARY_PROVIDER", raising=False)
    monkeypatch.delenv("FALLBACK_PROVIDER", raising=False)
    monkeypatch.setenv("ENABLE_LOCAL_BRIDGE", "false")
    monkeypatch.setenv("ENABLE_AGY_CLI", "false")
    monkeypatch.setenv("ENABLE_OPENCODE_CLI", "false")

    with pytest.raises(LLMConfigError):
        await extract_brief_components("I want an app for students to create notes.")


@pytest.mark.asyncio
async def test_repair_pass_recovers_from_malformed_json(monkeypatch) -> None:
    monkeypatch.setenv("PRIMARY_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-gem")
    monkeypatch.delenv("GROQ_API_KEY", raising=False)

    calls: list[str] = []

    async def mock_invoke(_client, spec, _prompt):
        calls.append(spec.name)
        if len(calls) == 1:
            return "{not valid json"
        return _valid_llm_json()

    monkeypatch.setattr("backend.llm_client._invoke_provider", mock_invoke)
    meta = await extract_brief_components("I want an app for students to create notes.")
    assert meta.provider == "gemini"
    assert meta.repair_attempted is True
    assert meta.used_fallback is False
    assert len(calls) == 2


@pytest.mark.asyncio
async def test_failover_to_fallback_provider_on_primary_timeout(monkeypatch) -> None:
    monkeypatch.setenv("PRIMARY_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-gem")
    monkeypatch.setenv("FALLBACK_PROVIDER", "groq")
    monkeypatch.setenv("GROQ_API_KEY", "fake-groq")

    async def mock_invoke(_client, spec, _prompt):
        if spec.name == "gemini":
            raise httpx.ReadTimeout("Timed out after 15s")
        return _valid_llm_json()

    monkeypatch.setattr("backend.llm_client._invoke_provider", mock_invoke)
    meta = await extract_brief_components("I want an app for students to create notes.")
    assert meta.provider == "groq"
    assert meta.used_fallback is True


@pytest.mark.asyncio
async def test_raises_provider_error_when_both_fail(monkeypatch) -> None:
    monkeypatch.setenv("PRIMARY_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-gem")
    monkeypatch.setenv("FALLBACK_PROVIDER", "groq")
    monkeypatch.setenv("GROQ_API_KEY", "fake-groq")

    async def mock_invoke(_client, spec, _prompt):
        raise httpx.ConnectError(f"{spec.name} unreachable")

    monkeypatch.setattr("backend.llm_client._invoke_provider", mock_invoke)
    with pytest.raises(LLMProviderError):
        await extract_brief_components("I want an app for students to create notes.")
