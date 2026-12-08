"""Zero-polling wake-up listener & relay helper for the BriefReady Antigravity bridge.

Supports BOTH local mode (`http://127.0.0.1:8000`) and authenticated remote VPS
relay mode (`--server https://...` with `X-Bridge-Token`), printing incoming
jobs cleanly to stdout and providing `--submit` for one-step HTTPS result return.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import sys
import time
import httpx


def _resolve_wait_url(server: str | None, url: str | None) -> tuple[str, str]:
    if url:
        clean_url = url.strip()
        base = clean_url.split("/api/bridge/wait", 1)[0].rstrip("/")
        return clean_url, base
    base = (server or os.getenv("BRIEFREADY_BRIDGE_SERVER") or "http://127.0.0.1:8000").strip().rstrip("/")
    return f"{base}/api/bridge/wait", base


def _resolve_headers(token: str | None) -> dict[str, str]:
    resolved = (
        token
        or os.getenv("BRIEFREADY_BRIDGE_TOKEN", "")
        or os.getenv("BRIDGE_SECRET", "")
    ).strip()
    return {"X-Bridge-Token": resolved} if resolved else {}


def _submit_job(
    server_base: str,
    job_id: str,
    file_path: str | None,
    headers: dict[str, str],
) -> int:
    if file_path:
        raw = Path(file_path).read_text(encoding="utf-8").strip()
    else:
        raw = sys.stdin.read().strip()
    if not raw:
        print("ERROR: Empty payload provided to --submit.", file=sys.stderr)
        return 2

    payload: dict | str = raw
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, dict):
            payload = parsed
    except json.JSONDecodeError:
        pass

    submit_url = f"{server_base.rstrip('/')}/api/bridge/submit"
    with httpx.Client(timeout=15.0) as client:
        resp = client.post(
            submit_url,
            headers=headers,
            json={"job_id": job_id, "payload": payload},
        )
    if resp.status_code != 200:
        print(
            f"ERROR: Submit failed ({resp.status_code}): {resp.text[:300]}",
            file=sys.stderr,
        )
        return 1
    print(f"SUBMITTED: {job_id} -> {submit_url}")
    return 0


def main() -> None:
    parser = argparse.ArgumentParser(description="BriefReady Antigravity Bridge Listener")
    parser.add_argument(
        "--server",
        default=None,
        help="BriefReady base URL (e.g. https://your-tunnel.trycloudflare.com)",
    )
    parser.add_argument(
        "--url",
        default=None,
        help="Explicit full bridge /wait endpoint URL override",
    )
    parser.add_argument(
        "--token",
        default=None,
        help="Shared X-Bridge-Token (or set BRIEFREADY_BRIDGE_TOKEN / BRIDGE_SECRET env)",
    )
    parser.add_argument(
        "--submit",
        metavar="JOB_ID",
        default=None,
        help="Submit completed JSON payload from stdin or --file to /api/bridge/submit",
    )
    parser.add_argument(
        "--file",
        default=None,
        help="JSON file path when using --submit",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=240.0,
        help="Max overall seconds to wait for a job before exiting (default: 240s)",
    )
    args = parser.parse_args()

    wait_url, server_base = _resolve_wait_url(args.server, args.url)
    headers = _resolve_headers(args.token)

    if args.submit:
        sys.exit(_submit_job(server_base, args.submit, args.file, headers))

    deadline = time.monotonic() + max(5.0, args.timeout)
    is_remote = not (
        server_base.startswith("http://127.0.0.1")
        or server_base.startswith("http://localhost")
    )

    with httpx.Client(timeout=None) as client:
        while time.monotonic() < deadline:
            remaining = max(1.0, min(55.0, deadline - time.monotonic()))
            try:
                resp = client.get(
                    wait_url,
                    headers=headers,
                    params={"timeout": round(remaining, 1)},
                    timeout=remaining + 5.0,
                )
                if resp.status_code == 200:
                    data = resp.json()
                    if data.get("status") == "job":
                        print("=== BRIEFREADY BRIDGE JOB ===")
                        print(f"JOB_ID: {data['job_id']}")
                        print(f"PROMPT_KIND: {data.get('prompt_kind', 'extract')}")
                        if is_remote:
                            print(f"SUBMIT_URL: {server_base}/api/bridge/submit")
                            print(
                                f"SUBMIT_CMD: python -m backend.listen_bridge --server {server_base} --submit {data['job_id']}"
                            )
                        else:
                            print(f"WRITE_TO: {data['write_to']}")
                        print("REQUEST_TEXT_START")
                        print(data["request_text"])
                        print("REQUEST_TEXT_END")
                        sys.stdout.flush()
                        sys.exit(0)
                    continue
                if resp.status_code == 401:
                    print(
                        "ERROR: Bridge rejected X-Bridge-Token (401). Set BRIEFREADY_BRIDGE_TOKEN.",
                        file=sys.stderr,
                    )
                    sys.exit(2)
                if resp.status_code == 404:
                    print(
                        "ERROR: Bridge endpoint returned 404 (set ENABLE_LOCAL_BRIDGE=true).",
                        file=sys.stderr,
                    )
                    sys.exit(2)
            except (httpx.ConnectError, httpx.ReadTimeout, httpx.RemoteProtocolError):
                time.sleep(0.35)
                continue
            except Exception as exc:
                print(f"Bridge listener error: {exc}", file=sys.stderr)
                time.sleep(0.5)
                continue

    print("IDLE_TIMEOUT: No analysis requests arrived before deadline.")
    sys.exit(1)


if __name__ == "__main__":
    main()
