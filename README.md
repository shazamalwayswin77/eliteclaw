# BriefReady — by EliteClaw

**Stop guessing vague client requests.** Paste an email, chat message, or rough idea and get a quote-verified draft brief, deliverables checklist, and prioritized client questions — without silently inventing missing requirements.

- **Live Web App (GitHub Pages):** https://shazamalwayswin77.github.io/eliteclaw/
- **Full-Stack VPS Mirror (Tailscale Funnel):** https://claw-vm.tail17a078.ts.net/
- **Source Repository:** https://github.com/shazamalwayswin77/eliteclaw

---

## Try It in 30 Seconds

1. Open [the live app](https://shazamalwayswin77.github.io/eliteclaw/) in any browser (no sign-in required).
2. Click **Vague Client Request** (`"Build a modern website quickly"`) and click **Review & Build Brief**.
3. Hover highlighted source spans on the left, click any **Quick choice** pill on the right to lock an assumption, and switch to **Deliverables**, **Client Questions**, or **Editable Brief** — watch **`To be confirmed`** fields update live with **`User-Decided`** provenance, then export via **Client Msg**, **Full Brief**, or **Copy `SPEC.md`**.

*(Also try **Personal Chrome Extension** and **Conflicting SaaS Brief** to test explicit scope exclusions and contradiction detection.)*

---

## How BriefReady Works (Architecture & Grounding)

1. **Structured AI Extraction (`backend/llm_client.py`, `backend/cli_providers.py`):** Sends the pasted request to the configured primary LLM under strict Pydantic schema validation, running at most **1 targeted JSON repair pass** if formatting fails before automatically failing over to the backup provider.
2. **Verbatim Quote & Brief Verification (`backend/verifier.py`, `backend/auditor.py`):** Checks every claimed quote character-for-character against the original text, downgrades unverified claims, drops ungrounded conflicts, and resets any invented brief detail (like `"5 pages"` or `"2 weeks"` on an unstated prompt) back to **`To be confirmed`**.
3. **Clear Provenance & Exports (`src/components/ReviewWorkspace.tsx`):** Source facts stay **`Confirmed`**, team choices or Quick Choice locks show **`User-Decided`** (Deep Cobalt badge, never disguised as client confirmation), and approved specs export cleanly as Client Message, Full Brief `.md`, or **`SPEC.md`**.
4. **Honest Outage Recovery & Privacy (`backend/rule_scanner.py`):** If AI inference fails, `/api/analyze` returns `502` and offers an explicit **Run Rule-Based Scan (AI Offline)** option rather than inventing text. Requests stay in memory only (no database), capped at `8,000` chars and rate-limited (`20 req/min` per IP).

---

## LLM Providers & Failover Setup

BriefReady separates extraction behind a unified provider router (`backend/llm_client.py`) supporting both headless VPS CLI providers and standard REST LLM APIs:

- **Primary — Antigravity CLI (`agy_cli`, model: `gemini-4-hydrogen-low`):** Runs a persistent, pre-warmed Antigravity `agy` worker pool over an `asyncio.Lock` queue on our Ubuntu VPS (`claw-vm`), eliminating cold-start overhead and free-tier token timeouts.
- **Automatic Failover — OpenCode v2 (`opencode`, model: `opencode/hy4-flash-free`):** Runs an always-on local OpenCode HTTP daemon (`opencode serve` on `127.0.0.1:4096`). If Antigravity CLI fails or times out (`35s`), FastAPI fails over automatically to OpenCode once per request.
- **Standard Cloud APIs (`gemini`, `groq`, `openrouter`):** Built-in HTTP adapters for Google Gemini (`gemini-flash-latest`), Groq (`openai/gpt-oss-120b`), and OpenRouter (`nvidia/nemotron-3.5-lightning:free`) — switching from VPS CLI inference to pooled cloud APIs only requires setting `PRIMARY_PROVIDER` and API keys in `.env`.

---

## Changes Made vs. Round 1 Plan

- **Domain-Agnostic Decision Areas:** Replaced fixed checklist categories with `3–6` dynamic areas tailored to each request, respecting explicit exclusions (`"just for me"`, `"no patient login"`).
- **Grounded Brief + 1-Click Quick Choices:** Upgraded plain bullets into 6 accessible multi-line spec sections with **`To be confirmed`** defaults, brief grounding enforcement, and clickable trade-off choices on every gap.
- **Production Hosting & Editorial UI:** Added permanent HTTPS routing via Tailscale Funnel (`https://claw-vm.tail17a078.ts.net/`), warm studio UI (`by EliteClaw` + direct GitHub button), pinned workspace tabs, and an **All open decisions resolved** handoff flow.

---

## Tech Stack & Rule 7 AI Disclosure

- **Frontend:** Next.js `15`, React `19`, TypeScript, Tailwind CSS `4`, `lucide-react`
- **Backend:** Python, FastAPI, Pydantic, HTTPX, Uvicorn (`python -m pytest -q`: **`55 passed`**)
- **Hosting:** GitHub Pages (static UI) + Ubuntu 24.04 VPS (`systemd` + Tailscale Funnel HTTPS)
- **AI Assistance Disclosure (Rule 7):** AI coding assistants supported code authoring, UI polish, and test writing; all architecture, verification gates, deployment, and live checks were reviewed and verified by the team.

---

## Run Locally

```bash
cp .env.example .env                 # set GEMINI/GROQ/OPENROUTER key or local Antigravity/OpenCode provider
pip install -r requirements.txt
uvicorn api.index:app --reload --port 8000
```

In a second terminal:

```bash
npm install
npm run dev
```

Run the backend test suite anytime with `python -m pytest -q`.

---

## Team Contributions & Round 3 Roadmap

- **Aradhy Singh (Technical Lead):** Full-stack architecture, quote & brief grounding gates, Antigravity CLI / OpenCode failover router, permanent VPS + Tailscale Funnel deployment, and editorial UI redesign.
- **Abhay Singh (Product & Research Lead):** Problem validation, end-to-end product workflow, prompt coverage & UX testing, and Round 1 / Round 2 documentation coordination.

**Planned Round 3 Improvements:**
1. **Persistent Project Memory:** Store brief versions and decision logs across sessions in SQLite or Postgres.
2. **Multi-Message Scope Drift Tracker (`POST /api/refine`):** Compare follow-up client messages against baseline scope to catch drift and contradictions.
3. **Collaborative Client Sign-Off Links:** Shareable review links where clients resolve open questions directly before kickoff.
