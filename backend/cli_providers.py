"""Local & VPS headless CLI providers for BriefReady (`agy_cli` and `opencode`).

Runs Antigravity CLI (`agy`) and OpenCode v2 (`opencode`) in non-interactive
headless mode without requiring external paid API keys or GUI sessions, while
remaining strictly disabled on Vercel serverless deployments.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
import json
import logging
import os
from pathlib import Path
import re
import shutil
import httpx

from backend.prompts import SYSTEM_PROMPT
from backend.schemas import LLMExtractionResult

logger = logging.getLogger(__name__)

_SANDBOX_ROOT = Path(__file__).resolve().parent / ".cli_sandbox"
_SCHEMA_PATH = _SANDBOX_ROOT / "extraction_schema.json"


class CLIProviderError(RuntimeError):
    """Raised when a headless CLI provider fails, times out, or is unavailable."""


def _is_vercel() -> bool:
    return os.getenv("VERCEL") == "1" or bool(os.getenv("VERCEL_ENV"))


def _parse_bool_flag(env_name: str) -> bool | None:
    raw = os.getenv(env_name, "").strip().lower()
    if raw in {"1", "true", "yes", "on"}:
        return True
    if raw in {"0", "false", "no", "off"}:
        return False
    return None


def _provider_explicitly_selected(name: str) -> bool:
    primary = os.getenv("PRIMARY_PROVIDER", "").strip().lower()
    fallback = os.getenv("FALLBACK_PROVIDER", "").strip().lower()
    return name in {primary, fallback}


def get_agy_bin() -> str:
    return os.getenv("AGY_BIN", "agy").strip() or "agy"


def get_opencode_bin() -> str:
    return os.getenv("OPENCODE_BIN", "opencode").strip() or "opencode"


def is_agy_cli_enabled() -> bool:
    """Enable `agy_cli` locally/VPS when explicitly turned on or binary is present."""
    if _is_vercel():
        return False
    flag = _parse_bool_flag("ENABLE_AGY_CLI")
    if flag is not None:
        return flag
    return _provider_explicitly_selected("agy_cli") and shutil.which(get_agy_bin()) is not None


def is_opencode_enabled() -> bool:
    """Enable `opencode` locally/VPS when explicitly turned on or binary/server is set."""
    if _is_vercel():
        return False
    flag = _parse_bool_flag("ENABLE_OPENCODE_CLI")
    if flag is not None:
        return flag
    if not _provider_explicitly_selected("opencode"):
        return False
    return bool(os.getenv("OPENCODE_SERVER_URL", "").strip()) or shutil.which(get_opencode_bin()) is not None


def get_cli_timeout_seconds() -> float:
    raw = os.getenv("CLI_TIMEOUT_SECONDS", "35").strip()
    try:
        parsed = float(raw)
        return max(5.0, min(parsed, 55.0))
    except ValueError:
        return 35.0


def use_agy_json_schema() -> bool:
    """Whether to pass `--json-schema` to `agy` (disable for 2x+ faster single-turn JSON)."""
    raw = os.getenv("AGY_USE_JSON_SCHEMA", "true").strip().lower()
    return raw not in {"0", "false", "no", "off"}


def _get_agy_max_turns(default_max: int = 30) -> int:
    raw = os.getenv("AGY_POOL_MAX_TURNS", str(default_max)).strip()
    try:
        return max(5, min(int(raw), 100))
    except ValueError:
        return default_max


def _ensure_sandbox_and_schema() -> Path:
    """Create an empty sandbox directory and sync LLMExtractionResult JSON schema."""
    _SANDBOX_ROOT.mkdir(parents=True, exist_ok=True)
    if not _SCHEMA_PATH.exists():
        _SCHEMA_PATH.write_text(
            json.dumps(LLMExtractionResult.model_json_schema(), separators=(",", ":")),
            encoding="utf-8",
        )
    return _SCHEMA_PATH


def _compact_system_prompt() -> str:
    """Minify the pretty-printed JSON template in SYSTEM_PROMPT while keeping all rules intact."""
    marker = "Return ONE valid JSON object (no markdown fences, no commentary):\n"
    if marker not in SYSTEM_PROMPT:
        return SYSTEM_PROMPT
    head, json_block = SYSTEM_PROMPT.split(marker, 1)
    compact_json = re.sub(r"\s*\n\s*", "", json_block).strip()
    return f"{head}{marker}{compact_json}"


_COMPACT_SYSTEM_PROMPT = _compact_system_prompt()


def _build_cli_prompt(user_prompt: str) -> str:
    use_compact = os.getenv("CLI_COMPACT_PROMPT", "true").strip().lower() not in {"0", "false", "no", "off"}
    sys_prompt = _COMPACT_SYSTEM_PROMPT if use_compact else SYSTEM_PROMPT
    return (
        "Do NOT call any tools, read files, inspect directories, or run commands. "
        "Reply directly in a single turn with ONLY one valid JSON object matching the schema.\n\n"
        f"{sys_prompt}\n\n{user_prompt}"
    )


async def _run_subprocess_capture(
    cmd: list[str],
    cwd: Path,
    timeout_seconds: float,
    extra_env: dict[str, str] | None = None,
) -> tuple[int, str, str]:
    """Run a CLI subprocess safely without shell expansion and kill cleanly on timeout."""
    env = os.environ.copy()
    if extra_env:
        env.update(extra_env)

    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            cwd=str(cwd),
            env=env,
            stdin=asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
    except FileNotFoundError as exc:
        raise CLIProviderError(f"CLI binary not found: {cmd[0]}") from exc

    try:
        stdout_b, stderr_b = await asyncio.wait_for(proc.communicate(), timeout=timeout_seconds)
    except TimeoutError as exc:
        proc.kill()
        await proc.wait()
        raise CLIProviderError(f"{cmd[0]} timed out after {timeout_seconds:.1f}s") from exc

    return (
        proc.returncode or 0,
        stdout_b.decode("utf-8", errors="replace").strip(),
        stderr_b.decode("utf-8", errors="replace").strip(),
    )


def _extract_agy_envelope_text(envelope: dict) -> str:
    status = str(envelope.get("status", "")).upper()
    if status and status != "SUCCESS":
        err = envelope.get("error") or status
        raise CLIProviderError(f"agy failed ({status}): {err}")

    structured = envelope.get("structured_output")
    if isinstance(structured, dict):
        return json.dumps(structured)
    if isinstance(structured, str) and structured.strip():
        return structured.strip()

    resp = envelope.get("response")
    if isinstance(resp, str) and resp.strip():
        return resp.strip()

    raise CLIProviderError("agy returned an empty response envelope.")


@dataclass
class _WarmAgyWorker:
    proc: asyncio.subprocess.Process
    turns_used: int = 0


class AgyStreamPool:
    """Recycled persistent `agy --input-format stream-json` worker for low-latency turns."""

    def __init__(self, max_turns_per_worker: int = 15) -> None:
        self._loop: asyncio.AbstractEventLoop | None = None
        self._lock: asyncio.Lock | None = None
        self._worker: _WarmAgyWorker | None = None
        self._max_turns = max_turns_per_worker

    def _ensure_lock(self) -> asyncio.Lock:
        loop = asyncio.get_running_loop()
        if self._loop is not loop or self._lock is None:
            self._loop = loop
            self._lock = asyncio.Lock()
            self._worker = None
        return self._lock

    async def _close_worker(self) -> None:
        worker = self._worker
        self._worker = None
        if worker is None:
            return
        try:
            if worker.proc.stdin is not None and not worker.proc.stdin.is_closing():
                worker.proc.stdin.close()
            if worker.proc.returncode is None:
                try:
                    await asyncio.wait_for(worker.proc.wait(), timeout=2.0)
                except TimeoutError:
                    worker.proc.kill()
                    await worker.proc.wait()
        except Exception:  # noqa: BLE001 — cleanup best-effort
            pass

    async def _spawn_worker(self, model: str, effort: str, schema_path: Path) -> _WarmAgyWorker:
        cmd = [
            get_agy_bin(),
            "--input-format",
            "stream-json",
            "--output-format",
            "stream-json",
            "--disable-slash-commands",
        ]
        if use_agy_json_schema():
            cmd.extend(["--json-schema", str(schema_path)])
        if model and model != "default":
            cmd.extend(["--model", model])
        if effort:
            cmd.extend(["--effort", effort])

        try:
            proc = await asyncio.create_subprocess_exec(
                *cmd,
                cwd=str(_SANDBOX_ROOT),
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
            )
        except FileNotFoundError as exc:
            raise CLIProviderError(f"agy binary not found: {get_agy_bin()}") from exc

        return _WarmAgyWorker(proc=proc, turns_used=0)

    async def ask(
        self,
        prompt_text: str,
        model: str,
        effort: str,
        timeout_seconds: float,
    ) -> str:
        schema_path = _ensure_sandbox_and_schema()
        lock = self._ensure_lock()
        max_turns = self._max_turns if self._max_turns != 30 else _get_agy_max_turns(30)

        async with lock:
            if (
                self._worker is None
                or self._worker.proc.returncode is not None
                or self._worker.turns_used >= max_turns
            ):
                await self._close_worker()
                self._worker = await self._spawn_worker(model, effort, schema_path)

            return await self._send_turn_locked(self._worker, prompt_text, timeout_seconds)

    async def _send_turn_locked(
        self,
        worker: _WarmAgyWorker,
        prompt_text: str,
        timeout_seconds: float,
    ) -> str:
        assert worker.proc.stdin is not None and worker.proc.stdout is not None
        msg = {"event": "user", "message": {"content": prompt_text}}
        try:
            worker.proc.stdin.write((json.dumps(msg) + "\n").encode("utf-8"))
            await worker.proc.stdin.drain()

            while True:
                raw_line = await asyncio.wait_for(
                    worker.proc.stdout.readline(),
                    timeout=timeout_seconds,
                )
                if not raw_line:
                    raise CLIProviderError("agy stream-json closed stdout unexpectedly.")
                line = raw_line.decode("utf-8", errors="replace").strip()
                if not line:
                    continue
                try:
                    event = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if event.get("event") == "result":
                    worker.turns_used += 1
                    payload = event.get("result") or {}
                    return _extract_agy_envelope_text(payload)
        except Exception:
            await self._close_worker()
            raise

    async def warm_if_primary(self) -> None:
        """Pre-warm `agy stream-json` sidecar + optional 1st-turn TLS/auth session on startup."""
        if _is_vercel() or os.getenv("PYTEST_CURRENT_TEST"):
            return
        if not is_agy_cli_enabled():
            return
        primary = os.getenv("PRIMARY_PROVIDER", "").strip().lower()
        if primary not in {"agy_cli", "agy", "antigravity_cli"}:
            return
        mode = os.getenv("AGY_CLI_MODE", "oneshot").strip().lower()
        if mode != "pool":
            return
        model = os.getenv("PRIMARY_MODEL", "").strip() or os.getenv("AGY_MODEL", "default").strip() or "default"
        effort = os.getenv("AGY_EFFORT", "low").strip() or "low"
        do_ping = os.getenv("AGY_PREWARM_PING", "true").strip().lower() not in {"0", "false", "no", "off"}
        lock = self._ensure_lock()
        async with lock:
            if self._worker is None or self._worker.proc.returncode is not None:
                try:
                    schema_path = _ensure_sandbox_and_schema()
                    self._worker = await self._spawn_worker(model, effort, schema_path)
                    if do_ping:
                        await self._send_turn_locked(self._worker, "Reply directly with {}", 30.0)
                    logger.info(
                        "Pre-warmed agy_pool worker (model=%s, effort=%s, ping=%s)",
                        model,
                        effort,
                        do_ping,
                    )
                except Exception as exc:  # noqa: BLE001 — non-fatal pre-warm failure
                    logger.warning("agy_pool pre-warm skipped: %s", exc)


agy_pool = AgyStreamPool(max_turns_per_worker=30)


async def call_agy_cli(
    user_prompt: str,
    model: str,
    timeout_seconds: float,
) -> str:
    """Invoke Antigravity CLI (`agy`) via warm stream-json pool or one-shot `-p`."""
    if not is_agy_cli_enabled():
        raise CLIProviderError("Antigravity CLI provider is disabled.")

    schema_path = _ensure_sandbox_and_schema()
    full_prompt = _build_cli_prompt(user_prompt)
    effort = os.getenv("AGY_EFFORT", "low").strip() or "low"
    mode = os.getenv("AGY_CLI_MODE", "oneshot").strip().lower()

    if mode == "pool":
        try:
            return await agy_pool.ask(
                prompt_text=full_prompt,
                model=model,
                effort=effort,
                timeout_seconds=timeout_seconds,
            )
        except Exception as exc:  # noqa: BLE001 — fall through once to stateless oneshot
            logger.warning("agy stream-json pool failed (%s); falling back to oneshot -p", exc)

    cmd = [
        get_agy_bin(),
        "-p",
        full_prompt,
        "--output-format",
        "json",
        "--disable-slash-commands",
        "--print-timeout",
        f"{int(timeout_seconds)}s",
    ]
    if use_agy_json_schema():
        cmd.extend(["--json-schema", str(schema_path)])
    if model and model != "default":
        cmd.extend(["--model", model])
    if effort:
        cmd.extend(["--effort", effort])

    code, stdout, stderr = await _run_subprocess_capture(
        cmd=cmd,
        cwd=_SANDBOX_ROOT,
        timeout_seconds=timeout_seconds,
    )
    if code != 0 and not stdout:
        raise CLIProviderError(f"agy exited with {code}: {stderr[:300]}")

    for line in reversed(stdout.splitlines()):
        stripped = line.strip()
        if not stripped:
            continue
        try:
            envelope = json.loads(stripped)
            if isinstance(envelope, dict) and ("status" in envelope or "structured_output" in envelope or "response" in envelope):
                return _extract_agy_envelope_text(envelope)
        except json.JSONDecodeError:
            continue

    raise CLIProviderError(
        f"Could not parse JSON envelope from agy (exit={code}): {stderr or stdout[:250]}"
    )


def _extract_opencode_text(stdout_text: str) -> str:
    """Extract model text from OpenCode v2 `--format json` NDJSON or JSON output."""
    text_chunks: list[str] = []
    for raw_line in stdout_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError:
            continue

        if not isinstance(obj, dict):
            continue

        event_type = str(obj.get("type") or obj.get("event") or "").lower()
        if event_type == "error":
            err_msg = obj.get("error") or obj.get("message") or str(obj)
            raise CLIProviderError(f"opencode error: {err_msg}")

        part = obj.get("part")
        if isinstance(part, dict) and isinstance(part.get("text"), str):
            text_chunks.append(part["text"])
            continue

        if event_type in {"text", "text_delta", "message"} and isinstance(obj.get("text"), str):
            text_chunks.append(obj["text"])
            continue

        if isinstance(obj.get("response"), str):
            text_chunks.append(obj["response"])
            continue

        if isinstance(obj.get("content"), str) and event_type not in {"user", "step_start"}:
            text_chunks.append(obj["content"])
            continue

        # Direct JSON fallback if the line itself is already the extraction payload
        if "decision_areas" in obj and "draft_brief" in obj:
            return line

    combined = "".join(text_chunks).strip()
    if combined:
        return combined

    # Final fallback: raw stdout if non-empty JSON already
    if stdout_text.lstrip().startswith("{"):
        return stdout_text.strip()

    raise CLIProviderError("opencode returned no extractable text output.")


class _OpencodeHTTPFallback(RuntimeError):
    """Signals that direct HTTP call could not match endpoint/schema; fall back cleanly to CLI."""


def _split_opencode_model(model: str) -> dict[str, str] | None:
    """Build OpenCode v2 `Model.Ref` (`id`, `providerID`, optional `variant`)."""
    raw = (model or "").strip()
    if not raw or raw == "default":
        return None
    variant: str | None = None
    if "#" in raw:
        raw, variant = raw.split("#", 1)
        variant = variant.strip() or None
    if "/" in raw:
        provider_id, model_id = raw.split("/", 1)
        ref = {"providerID": provider_id.strip(), "id": model_id.strip()}
    else:
        ref = {"providerID": "opencode", "id": raw}
    if variant:
        ref["variant"] = variant
    return ref


def _extract_opencode_http_text(body: object) -> str:
    """Extract assistant text from OpenCode v2 `/generate` or `/message` responses (skipping reasoning)."""
    data = body.get("data") if isinstance(body, dict) and "data" in body else body
    candidates = data if isinstance(data, list) else [data]
    chunks: list[str] = []

    for item in candidates:
        if not isinstance(item, dict):
            continue
        role_or_type = str(item.get("role") or item.get("type") or "").lower()
        if role_or_type in {"user", "idle"}:
            continue
        for key in ("parts", "content"):
            parts = item.get(key)
            if isinstance(parts, list):
                for part in parts:
                    if not isinstance(part, dict):
                        continue
                    ptype = str(part.get("type") or "").lower()
                    if ptype in {"reasoning", "step-start", "step-finish"}:
                        continue
                    if isinstance(part.get("text"), str) and part["text"]:
                        chunks.append(part["text"])
            elif isinstance(parts, str) and parts.strip():
                chunks.append(parts.strip())
        if not chunks and isinstance(item.get("text"), str) and item["text"].strip():
            chunks.append(item["text"].strip())
        if not chunks and isinstance(item.get("response"), str) and item["response"].strip():
            chunks.append(item["response"].strip())

    combined = "".join(chunks).strip()
    if combined:
        return combined
    if isinstance(data, dict) and "decision_areas" in data and "draft_brief" in data:
        return json.dumps(data)
    raise _OpencodeHTTPFallback("OpenCode HTTP response contained no extractable text parts.")


async def _call_opencode_http(
    server_url: str,
    full_prompt: str,
    model: str,
    timeout_seconds: float,
) -> str:
    """Call running `opencode serve` directly over HTTP, eliminating per-request CLI spawn."""
    base = server_url.rstrip("/")
    password = os.getenv("OPENCODE_PASSWORD", "").strip()
    auth = httpx.BasicAuth("opencode", password) if password else None
    model_ref = _split_opencode_model(model)

    async with httpx.AsyncClient(timeout=timeout_seconds, auth=auth) as client:
        create_payload: dict = {"title": "BriefReady"}
        if model_ref is not None:
            create_payload["model"] = model_ref
        create_resp = await client.post(f"{base}/api/session", json=create_payload)
        if create_resp.status_code in {400, 404, 405, 422}:
            raise _OpencodeHTTPFallback(f"POST /api/session -> HTTP {create_resp.status_code}")
        if create_resp.status_code == 401:
            raise CLIProviderError("opencode serve rejected authentication (401); check OPENCODE_PASSWORD.")
        create_resp.raise_for_status()
        create_body = create_resp.json()
        session_data = create_body.get("data") if isinstance(create_body, dict) and isinstance(create_body.get("data"), dict) else create_body
        session_id = session_data.get("id") if isinstance(session_data, dict) else None
        if not session_id:
            raise _OpencodeHTTPFallback("OpenCode /api/session returned no session id.")

        try:
            gen_resp = await client.post(
                f"{base}/api/session/{session_id}/generate",
                json={"prompt": full_prompt},
            )
            if gen_resp.status_code == 200:
                return _extract_opencode_http_text(gen_resp.json())
            if gen_resp.status_code not in {404, 405}:
                if gen_resp.status_code in {400, 422}:
                    raise _OpencodeHTTPFallback(
                        f"POST /api/session/{session_id}/generate -> HTTP {gen_resp.status_code}"
                    )
                gen_resp.raise_for_status()

            # Older/variant OpenCode v2 servers without /generate: /prompt + /wait + GET /message
            prompt_resp = await client.post(
                f"{base}/api/session/{session_id}/prompt",
                json={"text": full_prompt},
            )
            if prompt_resp.status_code in {400, 404, 405, 422}:
                raise _OpencodeHTTPFallback(
                    f"POST /api/session/{session_id}/prompt -> HTTP {prompt_resp.status_code}"
                )
            prompt_resp.raise_for_status()

            wait_resp = await client.post(
                f"{base}/api/experimental/session/{session_id}/wait",
            )
            if wait_resp.status_code in {404, 405}:
                raise _OpencodeHTTPFallback(
                    f"POST /api/experimental/session/{session_id}/wait -> HTTP {wait_resp.status_code}"
                )
            wait_resp.raise_for_status()

            msg_resp = await client.get(f"{base}/api/session/{session_id}/message")
            msg_resp.raise_for_status()
            return _extract_opencode_http_text(msg_resp.json())
        finally:
            try:
                await client.delete(f"{base}/api/session/{session_id}", timeout=2.0)
            except Exception:  # noqa: BLE001 — cleanup best-effort
                pass


async def _call_opencode_subprocess(
    full_prompt: str,
    server_url: str,
    model: str,
    timeout_seconds: float,
) -> str:
    cmd = [
        get_opencode_bin(),
        "run",
        "--format",
        "json",
        "--archived",
        "--auto",
    ]
    if server_url:
        cmd.extend(["--server", server_url])
    else:
        cmd.append("--standalone")

    if model and model != "default":
        cmd.extend(["--model", model])

    cmd.append(full_prompt)

    extra_env: dict[str, str] = {}
    password = os.getenv("OPENCODE_PASSWORD", "").strip()
    if password:
        extra_env["OPENCODE_PASSWORD"] = password

    code, stdout, stderr = await _run_subprocess_capture(
        cmd=cmd,
        cwd=_SANDBOX_ROOT,
        timeout_seconds=timeout_seconds,
        extra_env=extra_env or None,
    )
    if code != 0 and not stdout:
        raise CLIProviderError(f"opencode exited with {code}: {stderr[:300]}")

    return _extract_opencode_text(stdout)


async def call_opencode_cli(
    user_prompt: str,
    model: str,
    timeout_seconds: float,
) -> str:
    """Invoke OpenCode v2 via direct HTTP to `opencode serve` (auto-falling back to `opencode run`)."""
    if not is_opencode_enabled():
        raise CLIProviderError("OpenCode CLI provider is disabled.")

    _ensure_sandbox_and_schema()
    full_prompt = _build_cli_prompt(user_prompt)
    server_url = os.getenv("OPENCODE_SERVER_URL", "").strip()
    transport = os.getenv("OPENCODE_TRANSPORT", "auto").strip().lower() or "auto"

    if server_url and transport in {"auto", "http"}:
        try:
            return await _call_opencode_http(
                server_url=server_url,
                full_prompt=full_prompt,
                model=model,
                timeout_seconds=timeout_seconds,
            )
        except _OpencodeHTTPFallback as exc:
            if transport == "http":
                raise CLIProviderError(str(exc)) from exc
            logger.warning("OpenCode direct HTTP unavailable (%s); falling back to CLI run", exc)

    return await _call_opencode_subprocess(
        full_prompt=full_prompt,
        server_url=server_url,
        model=model,
        timeout_seconds=timeout_seconds,
    )
