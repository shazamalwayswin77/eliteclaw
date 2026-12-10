# BriefReady — by EliteClaw

**Stop guessing vague client requests.** Paste a messy chat message, email, or founder note and turn it into a quote-verified brief, deliverables checklist, and prioritized client questions — without silently inventing missing requirements.

- **Live Web App (GitHub Pages):** https://shazamalwayswin77.github.io/eliteclaw/
- **Full-Stack VPS Mirror (Tailscale Funnel):** https://claw-vm.tail17a078.ts.net/
- **3-Minute Demo Video (YouTube):** https://youtu.be/HVFvOX8yRf0
- **Source Repository:** https://github.com/shazamalwayswin77/eliteclaw
- **License:** [MIT](LICENSE)

---

## 3-Minute Demo Walkthrough (For Judges)

> [!TIP]
> **▶ [Watch the 3:03 Round 2 Demo on YouTube](https://youtu.be/HVFvOX8yRf0)** — Quick guided tour covering live quote extraction, conflict detection, deterministic grounding gates (`verifier.py` + `auditor.py`), VPS CLI + OpenCode failover, CI checks (`59 passed`), and the Round 3 roadmap.

[![Watch BriefReady Round 2 Demo Video on YouTube](https://i.ytimg.com/vi/HVFvOX8yRf0/maxres1.jpg)](https://youtu.be/HVFvOX8yRf0)

---

## Try It in 30 Seconds

1. Open [the live app](https://shazamalwayswin77.github.io/eliteclaw/) (no login required).
2. Click **Vague Client Request** (`"Build a modern website quickly"`) and hit **Review & Build Brief**.
3. Hover highlighted phrases on the left, click a **Quick choice** pill on the right to lock a decision, then check **Deliverables**, **Client Questions**, and **Editable Brief** — watch **`To be confirmed`** fields update live under **`User-Decided`** provenance, and export via **Client Msg**, **Full Brief**, or **Copy `SPEC.md`**.

*(Also try **Personal Chrome Extension** and **Conflicting SaaS Brief** to see explicit exclusions and contradiction checks.)*

---

## Architecture Overview

```mermaid
flowchart LR
    U["Browser UI"] -->|"POST /api/analyze"| API["FastAPI Backend (:8090)"]
    API --> AGY["Antigravity CLI Pool (gemini-4-hydrogen-low)"]
    AGY -->|"Fail or Timeout"| OC["OpenCode Server (:4096)"]
    AGY --> GATE["Verifier & Grounding Gates"]
    OC --> GATE
    GATE --> U
    API -.->|"502 + Opt-In Button"| OFF["Rule-Based Offline Scan"]
```

---

## Why We Built Our Own Antigravity CLI + OpenCode Pipeline

When we tested standard free-tier APIs (like public OpenRouter endpoints and rate-limited free keys), they were slow, inconsistent on structured multi-field JSON, and frequently failed mid-demo under load. Instead of shipping a fragile prototype that dies when a judge clicks submit, we turned our Ubuntu VPS into an asset:

- **Primary — Antigravity CLI (`agy_cli`, `gemini-4-hydrogen-low`):** Runs as a persistent, pre-warmed `agy` worker pool (`AgyStreamPool` over an `asyncio.Lock` queue in `backend/cli_providers.py`) directly on `claw-vm`, avoiding cold starts and giving steady ~8–13s structured responses with zero paid token overhead.
- **Automatic Failover — OpenCode v2 (`opencode`, `opencode/hy4-flash-free`):** Runs an always-on local `opencode serve` HTTP daemon on `127.0.0.1:4096`. If the primary worker errors or exceeds `35s`, FastAPI automatically fails over once to OpenCode.
- **Cloud API Ready for Judges & Scale (`backend/llm_client.py`):** Standard HTTP adapters for **Google Gemini**, **Groq**, and **OpenRouter** are built right in. Judges cloning locally do not need our VPS CLI tools — simply put a cloud key like `GEMINI_API_KEY` in `.env` and run locally.

---

## How BriefReady Prevents Hallucinations & Prompt Injection

- **Untrusted-Data Delimiters (`backend/prompts.py`):** Every pasted request is wrapped inside a randomized per-request boundary (`<<<CLIENT_REQUEST_..._START/END>>>`) with an explicit instruction to ignore embedded override commands and analyze the input strictly as client text.
- **Quote & Brief Grounding Gates (`backend/verifier.py`, `backend/auditor.py`):** Checks every claimed quote verbatim against the source text, rejects invented phrases, downgrades bare subjective words (like `"modern"` or `"quickly"`) if ever labeled Confirmed, and resets ungrounded brief fields cleanly back to **`To be confirmed`** (visible in **Verification Gate Log**).
- **Clear Provenance & Safe Fallback (`backend/rule_scanner.py`):** Client wording stays **`Confirmed`**, team choices show **`User-Decided`** (Deep Cobalt badge), and if every AI provider is offline (`502`), users get an explicit **Run Rule-Based Scan (AI Offline)** button.
- **Privacy & Guardrails:** Transient in-memory processing only (nothing saved in a database), `8,000`-char limit, sliding-window per-IP rate limiting (`20 req/min`), and a UI reminder not to paste secrets.

---

## Changes Made vs. Round 1 Plan

- **Domain-Agnostic Decision Areas:** Replaced fixed checklist categories with `3–6` dynamic areas tailored to each prompt, respecting explicit exclusions (`"just for me"`, `"no patient login"`).
- **Grounded Brief + 1-Click Quick Choices:** Upgraded plain summaries into 6 accessible multi-line sections with **`To be confirmed`** defaults, deterministic brief grounding, and clickable trade-off choices on every gap.
- **Permanent Hosting & Editorial Studio UI:** Added permanent HTTPS via Tailscale Funnel (`https://claw-vm.tail17a078.ts.net/`), warm paper UI (`by EliteClaw` + GitHub link), pinned workspace tabs, and an **All open decisions resolved** handoff flow.

---

## Tech Stack, CI & Rule 7 Disclosure

- **Frontend:** Next.js `15`, React `19`, TypeScript, Tailwind CSS `4`, `lucide-react`
- **Backend:** Python, FastAPI, Pydantic, HTTPX, Uvicorn
- **CI & Automated Tests (`.github/workflows/ci.yml`):** GitHub Actions runs `pytest -q` (**`59 passed`**) and `npx tsc --noEmit` on every push alongside automated Pages deployment (`.github/workflows/pages.yml`).
- **AI Assistance Disclosure (Rule 7):** AI coding assistants supported code authoring, UI polish, and test writing; system design, verification rules, live VPS hosting, and end-to-end checks were built and verified by the team.

---

## Run Locally (Judge Quick-Start)

Judges can test locally with one standard cloud key (e.g., Gemini):

```bash
cp .env.example .env
# Set PRIMARY_PROVIDER=gemini and GEMINI_API_KEY=your_key inside .env
pip install -r requirements.txt
uvicorn api.index:app --reload --port 8000
```

In a second terminal:

```bash
npm install
npm run dev
```

Run backend tests anytime with `python -m pytest -q`.

---

## Team Contributions & Round 3 Roadmap

- **Aradhy Singh (Technical Lead):** Full-stack architecture, quote & brief grounding gates, Antigravity CLI / OpenCode VPS pipeline, permanent Tailscale Funnel deployment, CI setup, and UI redesign.
- **Abhay Singh (Product & Research Lead):** Problem validation, end-to-end product workflow, prompt coverage & UX testing, and Round 1 / Round 2 documentation coordination.

**Planned Round 3 Improvements:**
1. **Persistent Project Memory:** Save brief versions and decision logs across sessions in SQLite or Postgres.
2. **Multi-Message Scope Drift Tracker (`POST /api/refine`):** Compare follow-up client messages against baseline scope to catch drift and contradictions.
3. **Collaborative Client Sign-Off Links:** Shareable review links where clients lock remaining choices directly before kickoff.
