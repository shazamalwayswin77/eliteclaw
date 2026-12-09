# BriefReady — Evidence-Backed Project Specification Reviewer

**Think before you build.** Paste a messy project request (chat message, client email, or rough founder note) and turn it into an inspected, quote-verified brief, deliverables checklist, and prioritized client questions list—without silently inventing missing requirements.

- **Live Web App (GitHub Pages):** [https://shazamalwayswin77.github.io/eliteclaw/](https://shazamalwayswin77.github.io/eliteclaw/)
- **Full-Stack VPS Mirror:** [https://obviously-simple-timeline-pills.trycloudflare.com/](https://obviously-simple-timeline-pills.trycloudflare.com/)
- **Source Repository:** [https://github.com/shazamalwayswin77/eliteclaw](https://github.com/shazamalwayswin77/eliteclaw)

---

## Core Product Workflow

1. **Paste One Project Request (`IntakeView`):**
   - Accepts free-form project requests (or 1-click sample prompts including `"Build a modern website quickly"`).
2. **Evidence-Highlighted Source + Dynamic Decision Areas (`EvidenceSourcePane`):**
   - Displays the exact original wording alongside color-coded, click-to-inspect highlights (**Confirmed**, **Unclear**, **Conflict**).
   - Derives `3–6` domain-appropriate **Decision Areas** dynamically (never forcing enterprise/SaaS fields onto small personal tools).
3. **Review & 1-Click Lock (`ReviewConflictsTab`):**
   - Separates **Confirmed & Quote-Verified** facts (including explicit exclusions like `"just for me"`, `"no patient login"`) from **Unclear Wording** (`"modern"`, `"quickly"`, `"simple"`), **Decisions Still Needed**, and **Contradictions**.
   - Provides **2–3 clickable Quick Choice pills** with trade-offs on every Unclear, Missing, and Conflict card alongside manual inline editing (`Resolve & Lock`).
   - Locking any choice unblocks linked deliverables, updates the live **Review & Conflicts** open-blocker counter, and updates matching `"To be confirmed"` fields inside the draft brief.
4. **Deliverables Checklist (`DeliverablesTab`) & Prioritized Questions (`QuestionsTab`):**
   - Splits even short requests into `3–5` concrete deliverables (`CONFIRMED_SCOPE` vs. `BLOCKED`), unblocking linked rows as gaps lock.
   - Ranks editable `P0`/`P1`/`P2` client questions linked back to open gaps.
5. **Structured Editable Brief & Exports (`EditableBriefTab`):**
   - Breaks the brief into explicit sections (**Summary**, **Target Users**, **Deliverables & Pages**, **Core Features**, **Timeline / Deadline**, **Content & Responsibilities**, **Constraints & Exclusions**, **Confirmed Scope**, and **Open Risks**).
   - Any unstated or vague field remains literally marked **`To be confirmed`** until explicitly confirmed or locked.
   - Exports cleanly via **Copy Client Message**, **Copy Full Brief (.md)**, and **Copy SPEC.md**.

---

## Product Architecture & Main Technical Decisions

```text
Next.js Static Export (GitHub Pages) / Production Next Server (VPS :3090)
   └─ POST /api/analyze ──► FastAPI Backend (Uvicorn on Ubuntu VPS :8090)
                               ├─ Primary Provider: Antigravity CLI persistent pool (`agy_cli`, gemini-4-hydrogen-low)
                               ├─ Single JSON Repair Pass on malformed output (bounded timeout, no fake brief fallback)
                               ├─ Automatic Failover: OpenCode v2 HTTP server (`opencode/hy4-flash-free` via /generate)
                               ├─ Deterministic Quote-Verification Gate (`backend/verifier.py`)
                               └─ Domain-Agnostic Auditor & Brief Field Mapper (`backend/auditor.py`)
```

### Key Technical Decisions

1. **"The Model Proposes. The Backend Checks." ([`backend/verifier.py`](backend/verifier.py)):**
   - Every quote cited by an LLM is verified deterministically to exact `[start:end]` character offsets in `source_text` (normalizing only curly quotes/whitespace while slicing the original input).
   - Fabricated or paraphrased quotes are rejected and downgraded (`downgraded_from_confirmed = True`); double-tagged spans across Confirmed and Unclear are deduplicated; invalid conflicts are dropped and surfaced inside **Verification Gate Log**.
2. **Literal `"To be confirmed"` Normalization & Deterministic Lock Mapping ([`backend/schemas.py`](backend/schemas.py), [`backend/auditor.py`](backend/auditor.py), [`src/lib/resolve.ts`](src/lib/resolve.ts)):**
   - Pydantic validators and `_normalize_draft_brief` coerce placeholders (`TBD`, `N/A`, `unknown`, empty values) and vague solo timing words (`quickly`, `ASAP`, `soon`) strictly to `"To be confirmed"`.
   - Each Unclear, Missing, and Conflict item carries a deterministic `brief_field` tag so locking a Quick Choice option or inline answer automatically flips the matching `"To be confirmed"` brief field (and reverts cleanly if reopened).
3. **Zero-Latency Quick Choices & Multi-Deliverable Expansion ([`backend/prompts.py`](backend/prompts.py)):**
   - `suggested_options` (`2–3` concrete options + trade-offs) and `3–5` workstream-level deliverables are produced inside the same single `/api/analyze` pass—avoiding multi-turn chatbot latency or scope drift.
4. **24/7 Low-RAM VPS Deployment With Bounded Failover ([`backend/cli_providers.py`](backend/cli_providers.py), [`backend/llm_client.py`](backend/llm_client.py)):**
   - Uses a warm persistent Antigravity CLI pool (`AGY_CLI_MODE=pool`, `AGY_USE_JSON_SCHEMA=false`, `AGY_PREWARM_PING=true`) bounded via systemd memory caps (`MemoryHigh=540M`, `MemoryMax=640M`), failing over cleanly once to OpenCode v2 HTTP (`/generate`) or optional HTTP API providers without fabricating a brief on total outage (`502`/`503`).

---

## Changes Made vs. Original Round 1 Plan

- **Static SaaS Checklist → Domain-Agnostic Dynamic Decision Areas:** Instead of forcing rigid multi-tenant enterprise checks onto every prompt, BriefReady infers `3–6` relevant areas per project and preserves explicit exclusions (e.g., `"just for me"`, `"no patient login"`).
- **Plain Summary → Explicit Structured Brief With `"To be confirmed"` Guards:** Expanded `DraftBrief` into explicit typed fields (Target Users, Deliverables & Pages, Core Features, Timeline / Deadline, Content & Responsibilities, Constraints & Exclusions) rather than a single prose summary.
- **Single Text Inputs → 1-Click Quick Choices (`suggested_options`) & Live Blocker Countdown:** Added guided clickable trade-off chips directly inside Review cards, auto-synced with deliverables and `DraftBrief` fields without bloating the UI with a multi-screen wizard.
- **Short-Prompt Single Deliverable → Multi-Workstream Deliverable Checklist:** Updated prompt instructions so even 4–6 word inputs split into `3–5` actionable deliverables linked to individual blockers.
- **Resilient Standalone 24/7 Hosting:** Evolved beyond desktop-only relay or single API key dependencies to a 24/7 Ubuntu VPS (`systemd` + `agy_cli` pool + OpenCode failover) fronted by Cloudflare Tunnel + GitHub Pages, eliminating `next/font/google` dynamic subset failures on `JetBrains Mono` by switching code monospace typography to system stacks.

---

## APIs, AI Models, Libraries & External Services Disclosed

- **Frontend Stack:** Next.js `15.3.4` (runtime `15.5.29` installed), React `19.1.0`, TypeScript `5.8.0`, Tailwind CSS `4.1.0`, `lucide-react` `0.511.0`.
- **Backend Stack:** Python 3, FastAPI (`>=0.115.0`), Pydantic (`>=2.9.0`), HTTPX (`>=0.27.2`), Uvicorn (`>=0.30.0`), `python-dotenv` (`>=1.0.1`), `pytest`, `pytest-asyncio`.
- **AI Models & Providers Used:**
  - **Primary (`agy_cli`):** Gemini 4 Hydrogen Low (`gemini-4-hydrogen-low`) via Antigravity CLI headless pool.
  - **Automatic Fallback (`opencode`):** `opencode/hy4-flash-free` via OpenCode v2 HTTP server (`/generate` with `/prompt` + `/wait` fallback).
  - **Optional HTTP Fallbacks ([`backend/llm_client.py`](backend/llm_client.py)):** Google Gemini API, Groq (`openai/gpt-oss-120b`), and OpenRouter (`nvidia/nemotron-3.5-lightning:free`) when API keys are configured.
- **Infrastructure & Services:** GitHub Pages static deployment (`.github/workflows/pages.yml`), Ubuntu 24.04 VPS (`systemd`), Cloudflare Tunnel (`trycloudflare.com`).
- **AI Coding Assistance Disclosure:** Significant portions of backend scaffolding, schema validators, React components, test cases, and deployment scripts were built with AI coding assistants and verified end-to-end by the team.

---

## Evidence of Testing & Observed Iterations

### Automated Verification Suite

- **Backend unit & prompt-coverage suite (`python -m pytest -q`):** **`52 passed`** across all 7 test modules (`tests/test_api.py`, `tests/test_auditor.py`, `tests/test_bridge.py`, `tests/test_cli_providers.py`, `tests/test_llm_client.py`, `tests/test_prompt_coverage.py`, `tests/test_verifier.py`), covering quote verification, smart-quote/newline span alignment, duplicate-span deduplication, `"To be confirmed"` coercion, `brief_field` inference, and honest `502`/`503` failure paths.
  - *(Note: When running `pytest` directly inside a deployed VPS directory where `.env` sets live CLI env vars, subprocess-mocked provider tests read `OPENCODE_SERVER_URL` from `.env` loaded by `api/index.py`.)*
- **Frontend type-check, state logic, & production build:** `npx tsc --noEmit`, live TypeScript verification of multi-gap locking/unblocking/reopen (`ALL_5_FIXES_VERIFIED_OK`), and `GITHUB_PAGES=true npm run build` all exited `0`.

### Live End-to-End Prompt Test Matrix (Against Deployed VPS Backend)

| Prompt Archetype | Latency | Verified Quotes | Deliverables | Key Verified Behavior |
|---|---:|---:|---:|---|
| `"Build a modern website quickly"` *(after multi-deliverable fix)* | `11.88s` | `2/2` (`0` rejected) | `4` (`BLOCKED`) | `timeline_deadline = "To be confirmed"`; `4` distinct workstreams (`Pages`, `Features`, `Visual UI`, `Content/Media/Hosting`) linked to separate `brief_field` blockers |
| `"Create a simple 2D arcade game"` | `12.71s` | `2/2` (`0` rejected) | `4` (`BLOCKED`) | Domain-specific game loop, controls, score & packaging deliverables; zero enterprise auth/SaaS bloat; `timeline_deadline = "To be confirmed"` |
| `"Build an offline-only bakery order tracker with real-time cloud inventory sync across stores."` | `14.20s` | `4/4` (`0` rejected) | `4` (`BLOCKED`) | Detected `1` verified contradiction (`offline-only` vs `real-time cloud inventory sync`) blocking `Sync & Storage Layer`; `brief_field = constraints_and_exclusions` |
| `"Build a 3-page clinic website (Home, Services, Contact form) launching by October 15. We will provide all logos and copy, with no patient login."` | `13.83s` | `5/5` (`0` rejected) | Extracted | Preserved stated date (`October 15`), pages (`Home, Services, Contact form`), exclusion (`No patient login`), and client responsibility; left unstated `target_users` as `"To be confirmed"` |
| `"Build a Chrome extension just for me that hides YouTube Shorts and shows a daily watch counter locally in the popup."` | `13.66s` | `4/4` (`0` rejected) | Extracted | Scoped cleanly to `Core Function`, `Target Browser & Sites`, `Trigger & UI`, `Permissions & Local Storage`; respected personal single-user constraint |

### Key Bugs Caught & Fixed During Testing

1. **Impact-Keyword Misclassification in `_infer_brief_field`:** Secondary impact text mentioning `"launch bottlenecks"` initially matched `timeline_deadline` ahead of `"Content & Responsibilities"`. Fixed by scoring `area` + `title` before scanning secondary impact descriptions.
2. **Static Review Tab Badge & `responsib` Regex Bug:** Fixed `ReviewWorkspace` tab counter to track live `coverage.open_blockers` down to `0` and added explicit `brief_field` metadata + fixed regex matching in `resolve.ts`.
3. **Exposed Debug Tunnel Bar on Production Landing Page:** Removed the developer `VPS Backend` URL override bar from `IntakeView.tsx`.
4. **VPS `next build` Font Crash & Missing `/api` Rewrite:** Replaced `JetBrains_Mono` (`next/font/google` failed on dynamic `/l/font?kit=...` URLs without `.woff2`) with system monospace stacks, and rebuilt VPS `.next` with `BACKEND_ORIGIN=http://127.0.0.1:8090`.

---

## Round 2 Named Improvements Delivered

1. **Strict Output Schema + Deterministic Quote Checks** (`backend/schemas.py`, `backend/verifier.py`, `backend/auditor.py`).
2. **Safe Timeout / Error Handling & Bounded Failover** (`backend/llm_client.py`, `backend/cli_providers.py`).
3. **Beginner Review UX + Prompt-Coverage Tests** (`IntakeView` sample pills, `ReviewConflictsTab` 1-click Quick Choice pills, `EditableBriefTab` `"To be confirmed"` badges, and `tests/test_prompt_coverage.py`).

---

## Team Member Contributions (Rule 14)

- **Aradhy Singh:** Repository owner (`shazamalwayswin77`), full-stack integration, VPS deployment & verification — *[Team to confirm exact personal contribution breakdown between Aradhy Singh & Abhay Singh in final submission portal]*.
- **Abhay Singh:** Product design, review workflow validation, & Round 1/Round 2 project coordination — *[Team to confirm exact personal contribution breakdown between Aradhy Singh & Abhay Singh in final submission portal]*.

---

## Known Limitations & Round 3 Roadmap (Three Improvements)

### Known Limitations (Round 2)
- Single-session client workspace (browser refresh clears inline edits unless exported as `.md` / Client Message / `SPEC.md`).
- Single-message intake (follow-up client replies are not automatically diffed against an earlier brief yet).
- Cloudflare Quick Tunnel URLs rotate if the tunnel daemon itself is restarted (mitigated by leaving `briefready-tunnel` running or binding a custom DNS hostname).

### Planned Round 3 Improvements
1. **Persistent Project Memory:** Save analyzed briefs, locked decisions, and revision history in a lightweight database (`SQLite` / `Postgres`) so teams can reopen and track projects across sessions.
2. **Multi-Message Scope Drift & Dependency Tracker:** Add a `POST /api/refine` follow-up workflow so users can paste client replies or change requests and see scope additions, deadline shifts, and new conflicts highlighted against the baseline spec.
3. **Collaborative Client Sign-Off Links:** Generate shareable client review links where stakeholders can resolve remaining blockers cleanly via Quick Choices and export an approved scope lock.
