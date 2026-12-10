"""Vercel Python FastAPI entrypoint (keep ONLY this .py file inside api/)."""

from __future__ import annotations

import asyncio
from collections import defaultdict
from contextlib import asynccontextmanager
import logging
import os
from pathlib import Path
import sys
import time
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Ensure repo root is importable when executed as a Vercel serverless function
_ROOT_DIR = Path(__file__).resolve().parent.parent
if str(_ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(_ROOT_DIR))

if not os.getenv("PYTEST_CURRENT_TEST"):
    load_dotenv(_ROOT_DIR / ".env")

from backend.auditor import build_verified_response  # noqa: E402
from backend.bridge import (  # noqa: E402
    bridge_hub,
    is_local_bridge_enabled,
    verify_bridge_token,
)
from backend.cli_providers import agy_pool  # noqa: E402
from backend.llm_client import (  # noqa: E402
    LLMConfigError,
    LLMProviderError,
    extract_brief_components,
    get_configured_providers,
)
from backend.rule_scanner import extract_offline_rule_based  # noqa: E402
from backend.schemas import AnalyzeRequest, AnalyzeResponse  # noqa: E402
from backend.verifier import verify_extraction  # noqa: E402

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

_RATE_LIMIT_WINDOW_SECONDS = 60.0
_RATE_BUCKETS: dict[str, list[float]] = defaultdict(list)


def reset_rate_limiter() -> None:
    """Clear per-IP request buckets (used in unit tests)."""
    _RATE_BUCKETS.clear()


def _get_rate_limit_max() -> int:
    raw = os.getenv("ANALYZE_RATE_LIMIT_PER_MIN", "20").strip()
    try:
        return max(1, int(raw))
    except ValueError:
        return 20


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _enforce_rate_limit(request: Request) -> None:
    ip = _client_ip(request)
    now = time.monotonic()
    cutoff = now - _RATE_LIMIT_WINDOW_SECONDS
    recent = [ts for ts in _RATE_BUCKETS[ip] if ts > cutoff]
    limit = _get_rate_limit_max()
    if len(recent) >= limit:
        _RATE_BUCKETS[ip] = recent
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded (max requests per minute reached). Please wait a moment and try again.",
            headers={"Retry-After": "60"},
        )
    recent.append(now)
    _RATE_BUCKETS[ip] = recent


def _allowed_cors_origins() -> list[str]:
    defaults = [
        "https://shazamalwayswin77.github.io",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3090",
    ]
    extra = [
        origin.strip().rstrip("/")
        for origin in os.getenv("CORS_ALLOW_ORIGINS", "").split(",")
        if origin.strip()
    ]
    seen: list[str] = []
    for origin in [*defaults, *extra]:
        if origin not in seen:
            seen.append(origin)
    return seen


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    warm_task = asyncio.create_task(agy_pool.warm_if_primary())
    try:
        yield
    finally:
        if not warm_task.done():
            warm_task.cancel()
        await agy_pool._close_worker()


app = FastAPI(
    title="BriefReady API",
    description="Evidence-backed requirement verification and deterministic quote gate.",
    version="0.2.0",
    lifespan=_lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_cors_origins(),
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class BridgeSubmitPayload(BaseModel):
    job_id: str
    payload: dict | str


@app.get("/api/health")
async def health_check() -> dict:
    providers = get_configured_providers()
    return {
        "status": "ok",
        "providers_configured": [
            {"provider": p.name, "model": p.model} for p in providers
        ],
        "bridge": bridge_hub.status(),
    }


@app.get("/api/bridge/wait")
async def bridge_wait(request: Request, timeout: float = 120.0) -> dict:
    """Long-poll endpoint for local/remote Antigravity bridge listener (disabled on Vercel)."""
    if not is_local_bridge_enabled():
        raise HTTPException(status_code=404, detail="Local bridge is disabled.")
    if not verify_bridge_token(request.headers.get("x-bridge-token")):
        raise HTTPException(status_code=401, detail="Invalid bridge token.")
    return await bridge_hub.wait_for_job(
        timeout_seconds=timeout,
        is_disconnected=request.is_disconnected,
    )


@app.post("/api/bridge/submit")
async def bridge_submit(request: Request, body: BridgeSubmitPayload) -> dict:
    """Direct HTTP submission endpoint resolving a pending bridge job."""
    if not is_local_bridge_enabled():
        raise HTTPException(status_code=404, detail="Local bridge is disabled.")
    if not verify_bridge_token(request.headers.get("x-bridge-token")):
        raise HTTPException(status_code=401, detail="Invalid bridge token.")
    accepted = bridge_hub.submit_result(body.job_id, body.payload)
    if not accepted:
        raise HTTPException(status_code=404, detail="Unknown or expired bridge job_id.")
    return {"status": "accepted", "job_id": body.job_id}


@app.post("/api/analyze", response_model=AnalyzeResponse)
async def analyze_request(request: Request, payload: AnalyzeRequest) -> AnalyzeResponse:
    """Extract, deterministically verify quotes, audit decision areas, and return brief."""
    _enforce_rate_limit(request)
    try:
        meta = await extract_brief_components(payload.request_text)
    except LLMConfigError as exc:
        logger.error("Configuration error: %s", exc)
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except LLMProviderError as exc:
        logger.error("Provider failure: %s", exc)
        raise HTTPException(
            status_code=502,
            detail=(
                "Analysis could not be completed reliably right now. "
                "No brief was fabricated. Please retry or run a rule-based scan."
            ),
        ) from exc

    outcome = verify_extraction(payload.request_text, meta.extraction)
    return build_verified_response(
        source_text=payload.request_text,
        extraction=meta.extraction,
        outcome=outcome,
        provider=meta.provider,
        model=meta.model,
        latency_ms=meta.latency_ms,
        used_fallback=meta.used_fallback,
        repair_attempted=meta.repair_attempted,
    )


@app.post("/api/analyze/offline", response_model=AnalyzeResponse)
async def analyze_request_offline(request: Request, payload: AnalyzeRequest) -> AnalyzeResponse:
    """Explicit opt-in deterministic rule-based scan when live AI providers are unavailable."""
    _enforce_rate_limit(request)
    started = time.perf_counter()
    extraction = extract_offline_rule_based(payload.request_text)
    outcome = verify_extraction(payload.request_text, extraction)
    latency_ms = max(1, int((time.perf_counter() - started) * 1000))
    return build_verified_response(
        source_text=payload.request_text,
        extraction=extraction,
        outcome=outcome,
        provider="deterministic_offline",
        model="rule-based-scanner (AI Offline)",
        latency_ms=latency_ms,
        used_fallback=True,
        repair_attempted=False,
    )
