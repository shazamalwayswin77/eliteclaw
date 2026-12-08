"""Zero-polling wake-up listener for the local BriefReady Antigravity bridge.

Holds a single long-lived HTTP GET to /api/bridge/wait and exits 0 the instant
a real extraction job arrives, printing the job payload straight to stdout so
the AI agent does not spend a tool call reading an inbox file.
"""

from __future__ import annotations

import argparse
import sys
import time
import httpx


def main() -> None:
    parser = argparse.ArgumentParser(description="BriefReady Antigravity Bridge Listener")
    parser.add_argument(
        "--url",
        default="http://127.0.0.1:8000/api/bridge/wait",
        help="Bridge wait endpoint URL",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=240.0,
        help="Max overall seconds to wait for a job before exiting (default: 240s)",
    )
    args = parser.parse_args()

    deadline = time.monotonic() + max(5.0, args.timeout)

    with httpx.Client(timeout=None) as client:
        while time.monotonic() < deadline:
            remaining = max(1.0, min(60.0, deadline - time.monotonic()))
            try:
                resp = client.get(
                    args.url,
                    params={"timeout": round(remaining, 1)},
                    timeout=remaining + 5.0,
                )
                if resp.status_code == 200:
                    data = resp.json()
                    if data.get("status") == "job":
                        print("=== BRIEFREADY BRIDGE JOB ===")
                        print(f"JOB_ID: {data['job_id']}")
                        print(f"PROMPT_KIND: {data.get('prompt_kind', 'extract')}")
                        print(f"WRITE_TO: {data['write_to']}")
                        print("REQUEST_TEXT_START")
                        print(data["request_text"])
                        print("REQUEST_TEXT_END")
                        sys.stdout.flush()
                        sys.exit(0)
                    continue
                if resp.status_code == 404:
                    print(
                        "ERROR: Local bridge endpoint returned 404 (set ENABLE_LOCAL_BRIDGE=true).",
                        file=sys.stderr,
                    )
                    sys.exit(2)
            except (httpx.ConnectError, httpx.ReadTimeout, httpx.RemoteProtocolError):
                # Backend may still be booting or restarting; retry quickly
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
