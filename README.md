# BriefReady — Evidence-Backed Project Specification Reviewer

**Think before you build.** Paste a messy project request (chat message, client email, or rough founder note) and turn it into an inspected, quote-verified brief, deliverables checklist, and prioritized client questions list—without silently inventing missing requirements.

- **Live Frontend:** [https://shazamalwayswin77.github.io/eliteclaw/](https://shazamalwayswin77.github.io/eliteclaw/)
- **Source Repository:** [https://github.com/shazamalwayswin77/eliteclaw](https://github.com/shazamalwayswin77/eliteclaw)

---

## Core Product Workflow

1. **Paste One Project Request (`IntakeView`):**
   - Accepts free-form project requests (or 1-click sample prompts including `"Build a modern website quickly"`).
2. **Evidence-Highlighted Source + Dynamic Decision Areas (`EvidenceSourcePane`):**
   - Displays the exact original wording alongside color-coded, click-to-inspect highlights (**Confirmed**, **Unclear**, **Conflict**).
   - Evaluates 3–6 domain-appropriate **Decision Areas** (never forcing enterprise/SaaS fields onto small personal tools).
3. **Review & 1-Click Lock (`ReviewConflictsTab`):**
   - Separates **Confirmed & Quote-Verified** facts (including explicit exclusions like `"just for me"`, `"no login"`) from **Unclear Wording** (`"modern"`, `"quickly"`, `"simple"`), **Decisions Still Needed** (deliverables, features, dates, responsibilities), and **Contradictions**.
   - Provides **2–3 clickable Quick Choice pills** with engineering trade-offs on every Unclear, Missing, and Conflict card alongside manual inline override (`Resolve & Lock`).
4. **Deliverables Checklist (`DeliverablesTab`) & Prioritized Questions (`QuestionsTab`):**
   - Separates `CONFIRMED_SCOPE` deliverables from `BLOCKED` deliverables (which unlock live when linked gaps are locked).
   - Generates editable `P0`/`P1`/`P2` client questions ranked by blocker impact.
5. **Structured Editable Brief & Exports (`EditableBriefTab`):**
   - Breaks the brief into explicit sections (**Summary**, **Target Users**, **Deliverables & Pages**, **Core Features**, **Timeline / Deadline**, **Content & Responsibilities**, **Constraints & Exclusions**, **Confirmed Scope**, and **Open Risks**).
   - Unconfirmed or vague fields remain explicitly marked **`To be confirmed`** until resolved.
   - Exports cleanly via **Copy Client Message**, **Copy Full Brief (.md)**, or **Copy SPEC.md**.

---

## Product Architecture & Main Technical Decisions

```text
Next.js Static Export (GitHub Pages)
   └─ POST /api/analyze ──► FastAPI Backend (Ubuntu VPS via systemd + Cloudflare Tunnel)
                               ├─ Primary Provider: Antigravity CLI persistent pool (`agy_cli`, gemini-4-hydrogen-low)
                               ├─ Single Repair Pass on malformed JSON (bounded timeout, no fabricated fallback)
                               ├─ Automatic Fallback: OpenCode v2 HTTP server (`opencode/hy4-flash-free` via /generate)
                               ├─ Deterministic Quote-Verification Gate (`backend/verifier.py`)
                               └─ Domain-Agnostic Auditor & Referential Integrity (`backend/auditor.py`)
```

### Key Architectural Choices

1. **"The Model Proposes. The Backend Checks." (`backend/verifier.py`):**
   - Every quoted claim from the LLM is deterministically matched back to exact character spans `[start:end]` in `source_text` (normalizing only curly quotes/whitespace while preserving exact source offsets).
   - Fabricated/paraphrased quotes are rejected and downgraded (`downgraded_from_confirmed = True`); double-tagged spans across Confirmed and Unclear are deduplicated automatically; invalid conflicts are dropped and logged in **Verification Gate Log**.
2. **Literal `"To be confirmed"` Normalization (`backend/schemas.py`, `backend/auditor.py`):**
   - Pydantic field validators and [`_normalize_draft_brief`](backend/auditor.py) normalize omitted placeholders (`TBD`, `N/A`, `unknown`, empty strings) and purely subjective timing words (`quickly`, `ASAP`, `soon`) strictly to `"To be confirmed"`.
3. **1-Click Suggested Options Without Extra Latency:**
   - Option choices and brief trade-offs (`suggested_options`) are returned inside the same single `/api/analyze` JSON pass so beginners resolve gaps in zero extra network calls.
4. **24/7 Low-RAM Persistent Pool + Bounded Failover (`backend/cli_providers.py`, `backend/llm_client.py`):**
   - Runs persistently via a warm `agy` CLI pool (`AGY_CLI_MODE=pool`, `AGY_USE_JSON_SCHEMA=false`, `AGY_PREWARM_PING=true`) with systemd memory bounds and automatic single failover to OpenCode / HTTP providers (`OPENROUTER_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`).

---

## APIs, AI Models, Libraries & External Services Disclosed

- **Frontend Stack:** Next.js `15.3.4`, React `19.1.0`, TypeScript `5.8.0`, Tailwind CSS `4.1.0`, `lucide-react` `0.511.0` (static export hosted on GitHub Pages).
- **Backend Stack:** Python 3, FastAPI (`>=0.115.0`), Pydantic (`>=2.9.0`), HTTPX (`>=0.27.2`), Uvicorn (`>=0.30.0`), `python-dotenv` (`>=1.0.1`), `pytest` / `pytest-asyncio`.
- **AI Models & Providers Used:**
  - **Primary Extraction (`agy_cli`):** Gemini 4 Hydrogen Low (`gemini-4-hydrogen-low`) via Antigravity CLI headless pool.
  - **Fallback Extraction (`opencode`):** `opencode/hy4-flash-free` via OpenCode v2 local HTTP API (`/generate` with `/prompt` + `/wait` fallback).
  - **Optional Cloud Providers (`llm_client.py`):** Google Gemini API, Groq (`openai/gpt-oss-120b`), and OpenRouter (`nvidia/nemotron-3.5-lightning:free`) when API keys are configured.
- **Infrastructure & Tunneling:** Ubuntu VPS (`systemd` services) + Cloudflare Quick Tunnel (`trycloudflare.com`) for HTTPS API routing to GitHub Pages.
- **AI Assistance Disclosure:** Significant portions of backend scaffolding, schema validators, React components, and test suites were co-authored with AI coding assistants and verified end-to-end by the team.

---

## Round 2 Three Named Improvements & Verification Evidence

1. **Strict Output Schema + Deterministic Quote Checks:**
   - Enforced via [`backend/schemas.py`](backend/schemas.py), [`backend/verifier.py`](backend/verifier.py), and [`backend/auditor.py`](backend/auditor.py).
2. **Safe Timeout / Error Handling & Failover:**
   - Enforced via [`backend/llm_client.py`](backend/llm_client.py) (1 primary + 1 bounded fallback + optional single JSON repair pass; honest `502`/`503` errors without fabricating fake briefs).
3. **Beginner Review UX + Prompt-Coverage Tests:**
   - Implemented 1-click **Sample Prompts** (`IntakeView`), **Quick Choice option chips** (`ReviewConflictsTab`), and structured **`To be confirmed`** brief fields (`EditableBriefTab`).
   - Added [`tests/test_prompt_coverage.py`](tests/test_prompt_coverage.py) covering `"Build a modern website quickly"`, explicit dates/deliverables/responsibilities extraction, and conflicting requirements.

### Local Verification Commands

```bash
# Backend unit & prompt-coverage tests
python -m pytest -q

# Frontend type-check & production static export build
npx tsc --noEmit
GITHUB_PAGES=true npm run build
```
