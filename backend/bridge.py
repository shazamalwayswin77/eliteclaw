"""Local-only zero-polling Antigravity IDE bridge for BriefReady.

Allows a local Antigravity agent (or subagent) to act as the structured
extraction provider during local development without API keys, while remaining
strictly disabled on Vercel / cloud deployments.
"""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
import hmac
import json
import logging
import os
from pathlib import Path
import time
import uuid

logger = logging.getLogger(__name__)

BRIDGE_OUT_DIR = Path(__file__).resolve().parent / ".bridge_out"


class BridgeUnavailableError(RuntimeError):
    """Raised when the local bridge is disabled or times out waiting for output."""


@dataclass
class _BridgeJob:
    job_id: str
    request_text: str
    prompt_kind: str
    created_at: float
    future: asyncio.Future[str]
    out_file: Path


class LocalBridgeHub:
    """In-memory event queue + 25ms outbox watcher for zero-polling local dispatch."""

    def __init__(self) -> None:
        self._loop: asyncio.AbstractEventLoop | None = None
        self._queue: asyncio.Queue[str] | None = None
        self._jobs: dict[str, _BridgeJob] = {}
        self._active_waiters: int = 0
        self._last_waiter_seen: float | None = None

    def _ensure_loop_state(self) -> tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]]:
        loop = asyncio.get_running_loop()
        if self._loop is not loop or self._queue is None:
            self._loop = loop
            self._queue = asyncio.Queue()
            self._jobs.clear()
            self._active_waiters = 0
            self._last_waiter_seen = None
        return loop, self._queue

    def is_listener_available(self) -> bool:
        """True if a worker is holding `/wait` open or reconnecting within the grace window."""
        if self._active_waiters > 0:
            return True
        if self._last_waiter_seen is None:
            return False
        return (time.monotonic() - self._last_waiter_seen) <= get_bridge_grace_seconds()

    def status(self) -> dict:
        return {
            "enabled": is_local_bridge_enabled(),
            "require_listener": is_bridge_require_listener(),
            "listener_connected": self.is_listener_available(),
            "active_waiters": self._active_waiters,
            "pending_jobs": len(self._jobs),
            "last_listener_seen_seconds_ago": (
                round(time.monotonic() - self._last_waiter_seen, 2)
                if self._last_waiter_seen is not None
                else None
            ),
        }

    def _cleanup_stale_files(self, max_age_seconds: float = 300.0) -> None:
        if not BRIDGE_OUT_DIR.exists():
            return
        now = time.time()
        for entry in BRIDGE_OUT_DIR.glob("*.json"):
            try:
                if (now - entry.stat().st_mtime) > max_age_seconds:
                    entry.unlink(missing_ok=True)
            except OSError:
                pass

    async def wait_for_job(
        self,
        timeout_seconds: float = 120.0,
        is_disconnected: Callable[[], Awaitable[bool]] | None = None,
    ) -> dict:
        """Block cleanly until an extraction job is queued, client disconnects, or timeout expires."""
        _, queue = self._ensure_loop_state()
        clamped = max(1.0, min(timeout_seconds, 300.0))
        self._active_waiters += 1
        self._last_waiter_seen = time.monotonic()
        try:
            deadline = time.monotonic() + clamped
            while True:
                if is_disconnected is not None and await is_disconnected():
                    return {"status": "disconnected"}
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    return {"status": "idle"}
                slice_timeout = min(remaining, 0.5) if is_disconnected is not None else remaining
                try:
                    job_id = await asyncio.wait_for(queue.get(), timeout=slice_timeout)
                except TimeoutError:
                    self._last_waiter_seen = time.monotonic()
                    continue

                if is_disconnected is not None and await is_disconnected():
                    # Re-queue so a healthy listener picks up this job immediately
                    await queue.put(job_id)
                    return {"status": "disconnected"}

                job = self._jobs.get(job_id)
                if job is None or job.future.done():
                    continue
                return {
                    "status": "job",
                    "job_id": job.job_id,
                    "prompt_kind": job.prompt_kind,
                    "write_to": str(job.out_file),
                    "submit_url": "/api/bridge/submit",
                    "request_text": job.request_text,
                }
        finally:
            self._active_waiters = max(0, self._active_waiters - 1)
            self._last_waiter_seen = time.monotonic()

    def submit_result(self, job_id: str, payload: str | dict) -> bool:
        """Resolve a pending bridge job immediately from an HTTP POST or test."""
        job = self._jobs.get(job_id)
        if job is None or job.future.done():
            return False
        raw_text = payload if isinstance(payload, str) else json.dumps(payload)
        if not raw_text.strip():
            return False
        job.future.set_result(raw_text)
        return True

    async def _watch_outbox_file(self, job: _BridgeJob) -> None:
        """Check the job's dedicated outbox file every 25ms while a job is in flight."""
        while not job.future.done():
            if job.out_file.exists():
                try:
                    raw_text = job.out_file.read_text(encoding="utf-8").strip()
                    if raw_text:
                        json.loads(raw_text)
                        if not job.future.done():
                            job.future.set_result(raw_text)
                        return
                except (OSError, json.JSONDecodeError):
                    # File may still be flushing; retry on next 25ms tick
                    pass
            await asyncio.sleep(0.025)

    async def request_extraction(
        self,
        request_text: str,
        timeout_seconds: float,
        prompt_kind: str = "extract",
    ) -> str:
        """Enqueue a job and wait for either POST /api/bridge/submit or .bridge_out file."""
        if not is_local_bridge_enabled():
            raise BridgeUnavailableError("Local Antigravity bridge is disabled.")
        if is_bridge_require_listener() and not self.is_listener_available():
            raise BridgeUnavailableError("Antigravity relay listener is offline.")

        BRIDGE_OUT_DIR.mkdir(parents=True, exist_ok=True)
        self._cleanup_stale_files()

        loop, queue = self._ensure_loop_state()
        job_id = uuid.uuid4().hex[:10]
        out_file = BRIDGE_OUT_DIR / f"{job_id}.json"
        out_file.unlink(missing_ok=True)

        job = _BridgeJob(
            job_id=job_id,
            request_text=request_text,
            prompt_kind=prompt_kind,
            created_at=time.monotonic(),
            future=loop.create_future(),
            out_file=out_file,
        )
        self._jobs[job_id] = job
        watcher = asyncio.create_task(self._watch_outbox_file(job))

        try:
            await queue.put(job_id)
            return await asyncio.wait_for(job.future, timeout=timeout_seconds)
        except TimeoutError as exc:
            raise BridgeUnavailableError(
                f"Antigravity bridge timed out after {timeout_seconds:.1f}s waiting for job {job_id}."
            ) from exc
        finally:
            watcher.cancel()
            try:
                await watcher
            except asyncio.CancelledError:
                pass
            self._jobs.pop(job_id, None)
            out_file.unlink(missing_ok=True)


bridge_hub = LocalBridgeHub()


def is_local_bridge_enabled() -> bool:
    """Return True only when running locally with bridge explicitly enabled."""
    if os.getenv("VERCEL") == "1" or os.getenv("VERCEL_ENV"):
        return False

    flag = os.getenv("ENABLE_LOCAL_BRIDGE", "").strip().lower()
    if flag in {"1", "true", "yes", "on"}:
        return True
    if flag in {"0", "false", "no", "off"}:
        return False

    primary = os.getenv("PRIMARY_PROVIDER", "").strip().lower()
    fallback = os.getenv("FALLBACK_PROVIDER", "").strip().lower()
    return primary in {"antigravity", "bridge"} or fallback in {"antigravity", "bridge"}


def get_bridge_timeout_seconds() -> float:
    raw = os.getenv("BRIDGE_TIMEOUT_SECONDS", "35").strip()
    try:
        parsed = float(raw)
        return max(5.0, min(parsed, 55.0))
    except ValueError:
        return 35.0


def get_bridge_model_name() -> str:
    return os.getenv("BRIDGE_MODEL", "antigravity-flash-bridge").strip() or "antigravity-flash-bridge"


def get_bridge_secret() -> str:
    return os.getenv("BRIDGE_SECRET", "").strip()


def verify_bridge_token(token: str | None) -> bool:
    """Validate `X-Bridge-Token` using constant-time comparison when `BRIDGE_SECRET` is set."""
    secret = get_bridge_secret()
    if not secret:
        return True
    if not token:
        return False
    return hmac.compare_digest(token.strip(), secret)


def is_bridge_require_listener() -> bool:
    raw = os.getenv("BRIDGE_REQUIRE_LISTENER", "false").strip().lower()
    return raw in {"1", "true", "yes", "on"}


def get_bridge_grace_seconds() -> float:
    raw = os.getenv("BRIDGE_GRACE_SECONDS", "3.0").strip()
    try:
        parsed = float(raw)
        return max(0.5, min(parsed, 15.0))
    except ValueError:
        return 3.0
