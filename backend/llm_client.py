"""Minimal 2-provider LLM router (1 pinned primary + 1 automatic fallback).

Strictly enforces per-provider timeouts, native JSON responses, optional
single-shot repair on invalid JSON, and loud failure (no fake brief fallback).
Supports HTTP providers (openrouter/gemini/groq), local IDE bridge (`antigravity`),
and headless CLI providers (`opencode`, `agy_cli`).
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
import json
import logging
import os
import re
import time
import httpx
from pydantic import ValidationError

from backend.bridge import (
    bridge_hub,
    get_bridge_model_name,
    get_bridge_timeout_seconds,
    is_bridge_require_listener,
    is_local_bridge_enabled,
)
from backend.cli_providers import (
    call_agy_cli,
    call_opencode_cli,
    get_cli_timeout_seconds,
    is_agy_cli_enabled,
    is_opencode_enabled,
)
from backend.prompts import SYSTEM_PROMPT, build_repair_prompt, build_user_prompt
from backend.schemas import LLMExtractionResult

logger = logging.getLogger(__name__)


class LLMConfigError(RuntimeError):
    """Raised when no server-side LLM API key is configured."""


class LLMProviderError(RuntimeError):
    """Raised when configured providers fail or produce invalid output."""


@dataclass(frozen=True)
class ProviderSpec:
    name: str
    model: str
    api_key: str


@dataclass(frozen=True)
class ExtractionMeta:
    extraction: LLMExtractionResult
    provider: str
    model: str
    latency_ms: int
    used_fallback: bool
    repair_attempted: bool


def _get_timeout_seconds() -> float:
    raw = os.getenv("LLM_TIMEOUT_SECONDS", "15").strip()
    try:
        parsed = float(raw)
        return max(5.0, min(parsed, 22.0))
    except ValueError:
        return 15.0


def _normalize_provider_name(provider: str) -> str:
    normalized = provider.strip().lower()
    if normalized == "bridge":
        return "antigravity"
    if normalized in {"agy", "antigravity_cli"}:
        return "agy_cli"
    return normalized


def _resolve_api_key(provider: str) -> str:
    normalized = _normalize_provider_name(provider)
    if normalized == "gemini":
        return os.getenv("GEMINI_API_KEY", "").strip()
    if normalized == "groq":
        return os.getenv("GROQ_API_KEY", "").strip()
    if normalized == "openrouter":
        return os.getenv("OPENROUTER_API_KEY", "").strip()
    if normalized == "antigravity":
        if not is_local_bridge_enabled():
            return ""
        if is_bridge_require_listener() and not bridge_hub.is_listener_available():
            return ""
        return "local-bridge"
    if normalized == "agy_cli":
        return "local-cli" if is_agy_cli_enabled() else ""
    if normalized == "opencode":
        return "local-cli" if is_opencode_enabled() else ""
    return ""


def _default_model_for(provider: str) -> str:
    normalized = _normalize_provider_name(provider)
    if normalized == "gemini":
        return "gemini-flash-latest"
    if normalized == "groq":
        return "openai/gpt-oss-120b"
    if normalized == "openrouter":
        return "nvidia/nemotron-3.5-lightning:free"
    if normalized == "antigravity":
        return get_bridge_model_name()
    if normalized == "agy_cli":
        return os.getenv("AGY_MODEL", "default").strip() or "default"
    if normalized == "opencode":
        return (
            os.getenv("OPENCODE_MODEL", "opencode/deepseek-v4.1-flash-free").strip()
            or "opencode/deepseek-v4.1-flash-free"
        )
    return ""


def get_configured_providers() -> list[ProviderSpec]:
    """Return at most 2 active providers from [primary, fallback, backup]."""
    specs: list[ProviderSpec] = []
    seen: set[tuple[str, str]] = set()
    slots = [
        ("PRIMARY_PROVIDER", "PRIMARY_MODEL", "gemini"),
        ("FALLBACK_PROVIDER", "FALLBACK_MODEL", "groq"),
        ("BACKUP_PROVIDER", "BACKUP_MODEL", ""),
    ]

    for prov_env, model_env, default_prov in slots:
        raw_name = os.getenv(prov_env, default_prov).strip()
        if not raw_name:
            continue
        name = _normalize_provider_name(raw_name)
        model = os.getenv(model_env, "").strip() or _default_model_for(name)
        api_key = _resolve_api_key(name)
        if not api_key or (name, model) in seen:
            continue
        seen.add((name, model))
        specs.append(ProviderSpec(name=name, model=model, api_key=api_key))
        if len(specs) >= 2:
            break

    return specs


def _strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    fence_match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if fence_match:
        return fence_match.group(1).strip()
    embedded_fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if embedded_fence:
        return embedded_fence.group(1).strip()
    return cleaned


def _parse_extraction_json(raw_text: str) -> LLMExtractionResult:
    cleaned = _strip_json_fences(raw_text)
    data = json.loads(cleaned)
    return LLMExtractionResult.model_validate(data)


async def _call_gemini(
    client: httpx.AsyncClient,
    spec: ProviderSpec,
    user_prompt: str,
) -> str:
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{spec.model}:generateContent?key={spec.api_key}"
    )
    payload = {
        "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }
    resp = await client.post(url, json=payload)
    resp.raise_for_status()
    body = resp.json()
    candidates = body.get("candidates") or []
    if not candidates:
        raise LLMProviderError("Gemini returned no candidates.")
    parts = candidates[0].get("content", {}).get("parts") or []
    text = "".join(p.get("text", "") for p in parts).strip()
    if not text:
        raise LLMProviderError("Gemini returned empty response text.")
    return text


async def _call_openai_compatible(
    client: httpx.AsyncClient,
    base_url: str,
    spec: ProviderSpec,
    user_prompt: str,
    extra_headers: dict[str, str] | None = None,
    extra_payload: dict | None = None,
    use_response_format: bool = True,
) -> str:
    headers = {
        "Authorization": f"Bearer {spec.api_key}",
        "Content-Type": "application/json",
    }
    if extra_headers:
        headers.update(extra_headers)

    payload: dict = {
        "model": spec.model,
        "temperature": 0.1,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
    }
    if use_response_format:
        payload["response_format"] = {"type": "json_object"}
    if extra_payload:
        payload.update(extra_payload)

    resp = await client.post(f"{base_url}/chat/completions", headers=headers, json=payload)
    resp.raise_for_status()
    body = resp.json()
    choices = body.get("choices") or []
    if not choices:
        raise LLMProviderError(f"{spec.name} returned no choices.")
    content = (choices[0].get("message") or {}).get("content", "").strip()
    if not content:
        raise LLMProviderError(f"{spec.name} returned empty content.")
    return content


async def _invoke_provider(
    client: httpx.AsyncClient,
    spec: ProviderSpec,
    user_prompt: str,
) -> str:
    if spec.name == "antigravity":
        return await bridge_hub.request_extraction(
            request_text=user_prompt,
            timeout_seconds=get_bridge_timeout_seconds(),
            prompt_kind="repair" if "failed schema parsing" in user_prompt else "extract",
        )
    if spec.name == "agy_cli":
        return await call_agy_cli(
            user_prompt=user_prompt,
            model=spec.model,
            timeout_seconds=get_cli_timeout_seconds(),
        )
    if spec.name == "opencode":
        return await call_opencode_cli(
            user_prompt=user_prompt,
            model=spec.model,
            timeout_seconds=get_cli_timeout_seconds(),
        )
    if spec.name == "gemini":
        return await _call_gemini(client, spec, user_prompt)
    if spec.name == "groq":
        return await _call_openai_compatible(
            client, "https://api.groq.com/openai/v1", spec, user_prompt
        )
    if spec.name == "openrouter":
        return await _call_openai_compatible(
            client,
            "https://openrouter.ai/api/v1",
            spec,
            user_prompt,
            extra_headers={"X-Title": "BriefReady"},
            extra_payload={"reasoning": {"enabled": False}, "max_tokens": 1600},
            use_response_format=False,
        )
    raise LLMProviderError(f"Unsupported provider: {spec.name}")


def _timeout_for_provider(provider_name: str, default_http_timeout: float) -> float:
    if provider_name == "antigravity":
        return get_bridge_timeout_seconds()
    if provider_name in {"agy_cli", "opencode"}:
        return get_cli_timeout_seconds()
    return default_http_timeout


async def extract_brief_components(request_text: str) -> ExtractionMeta:
    """Call Primary provider (and Fallback once on failure) to get structured JSON."""
    providers = get_configured_providers()
    if not providers:
        raise LLMConfigError(
            "Server LLM API keys are not configured. Set GEMINI_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY (or enable local Antigravity/OpenCode provider)."
        )

    http_timeout = _get_timeout_seconds()
    user_prompt = build_user_prompt(request_text)
    errors: list[str] = []

    async with httpx.AsyncClient(timeout=http_timeout) as client:
        for idx, spec in enumerate(providers):
            used_fallback = idx > 0
            repair_attempted = False
            started = time.perf_counter()
            provider_timeout = _timeout_for_provider(spec.name, http_timeout)
            prompt_payload = request_text if spec.name == "antigravity" else user_prompt
            try:
                raw_text = await asyncio.wait_for(
                    _invoke_provider(client, spec, prompt_payload),
                    timeout=provider_timeout,
                )
                try:
                    extraction = _parse_extraction_json(raw_text)
                except (json.JSONDecodeError, ValidationError) as parse_err:
                    # Single targeted JSON repair pass on malformed response
                    repair_attempted = True
                    logger.warning(
                        "Malformed JSON from %s (%s); attempting 1 repair call: %s",
                        spec.name,
                        spec.model,
                        parse_err,
                    )
                    repair_prompt = build_repair_prompt(raw_text, str(parse_err))
                    repaired_text = await asyncio.wait_for(
                        _invoke_provider(client, spec, repair_prompt),
                        timeout=provider_timeout,
                    )
                    extraction = _parse_extraction_json(repaired_text)

                latency_ms = int((time.perf_counter() - started) * 1000)
                return ExtractionMeta(
                    extraction=extraction,
                    provider=spec.name,
                    model=spec.model,
                    latency_ms=latency_ms,
                    used_fallback=used_fallback,
                    repair_attempted=repair_attempted,
                )
            except Exception as exc:  # noqa: BLE001 — log and fail over cleanly to fallback provider
                err_msg = f"{type(exc).__name__}: {exc}" if str(exc) else type(exc).__name__
                logger.warning("Provider %s (%s) failed: %s", spec.name, spec.model, err_msg)
                errors.append(f"{spec.name}: {err_msg}")

    raise LLMProviderError(
        "Extraction providers failed or returned invalid structured output. "
        + " | ".join(errors)
    )
