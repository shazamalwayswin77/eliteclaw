# BriefReady — Evidence-Backed Project Specification Reviewer

**Think before you build.** Paste a messy project request (chat message, client email, or rough founder note) and turn it into an inspected, quote-verified brief, deliverables checklist, and prioritized client questions list—without silently inventing missing requirements.

- **Live Web App (GitHub Pages):** [https://shazamalwayswin77.github.io/eliteclaw/](https://shazamalwayswin77.github.io/eliteclaw/)
- **Full-Stack VPS Mirror (Permanent):** [https://claw-vm.tail17a078.ts.net/](https://claw-vm.tail17a078.ts.net/)
- **Source Repository:** [https://github.com/shazamalwayswin77/eliteclaw](https://github.com/shazamalwayswin77/eliteclaw)

---

## Core Product Workflow

1. **Paste One Project Request (`IntakeView`):**
   - Accepts free-form project requests (or 1-click sample prompts including `"Build a modern website quickly"`).
   - Displays a 3-step live loading state (`1/3 Sending request...` → `2/3 Extracting claims & options...` → `3/3 Verifying quotes & coverage...`).
2. **Evidence-Highlighted Source + Dynamic Decision Areas (`EvidenceSourcePane`):**
   - Displays the exact original wording alongside color-coded, click-to-inspect highlights (**Confirmed**, **Unclear**, **Conflict**).
   - Derives `3–6` domain-appropriate **Decision Areas** dynamically (never forcing enterprise/SaaS fields onto small personal tools).
3. **Review & 1-Click Lock (`ReviewConflictsTab`):**
   - Separates **Confirmed & Quote-Verified** facts (including explicit exclusions like `"just for me"`, `"no patient login"`) from **Unclear Wording** (`"modern"`, `"quickly"`, `"simple"`), **Decisions Still Needed**, and **Contradictions**.
   - Provides **2–3 clickable Quick Choice pills** with trade-offs on every Unclear, Missing, and Conflict card alongside manual inline editing (`Resolve & Lock`).
4. **Explicit Provenance (`DeliverablesTab`) & Prioritized Questions (`QuestionsTab`):**
   - Separates verbatim **`Verified Scope`** (`CONFIRMED_SCOPE`), explicit **`User-Decided`** (`USER_DECIDED`), and **`Blocked`** (`BLOCKED`) deliverables, unblocking rows live as gaps resolve.
   - Ranks editable `P0`/`P1`/`P2` client questions linked back to open gaps.
5. **Structured Editable Brief & Exports (`EditableBriefTab`):**
   - Renders accessible multi-line `<textarea>` fields (`htmlFor`/`id`) for **Summary**, **Target Users**, **Deliverables & Pages**, **Core Features**, **Timeline / Deadline**, **Content & Responsibilities**, **Constraints & Exclusions**, **Confirmed Scope**, and **Open Risks**.
   - Header chips split provenance clearly into **Verified · User-Decided · To be confirmed**.
   - Exports cleanly via **Copy Client Message**, **Copy Full Brief (.md)**, and **Copy SPEC.md**.

---

## Product Architecture & Main Technical Decisions

```text
Next.js Static Export (GitHub Pages) / Production Next Server (VPS :3090)
   ├─ POST /api/analyze ──► FastAPI Backend (Uvicorn on Ubuntu VPS :8090, Rate-Limited)
   │                           ├─ Primary Provider: Antigravity CLI persistent pool (`agy_cli`, gemini-4-hydrogen-low)
   │                           ├─ Single JSON Repair Pass on malformed output (bounded timeout, 502 on outage)
   │                           ├─ Automatic Failover: OpenCode v2 HTTP server (`opencode/hy4-flash-free` via /generate)
   │                           ├─ Deterministic Quote-Verification Gate (`backend/verifier.py`)
   │                           └─ Brief Grounding Gate & Domain-Agnostic Auditor (`backend/auditor.py`)
   └─ POST /api/analyze/offline ──► Opt-in Deterministic Rule Scanner (explicitly triggered only after 502/offline)
```

### Key Technical Decisions

1. **Double Grounding Gate (`backend/verifier.py` + `backend/auditor.py`):**
   - **Quote Gate:** Every quoted claim from the LLM is deterministically matched back to exact character spans `[start:end]` in `source_text`; fabricated quotes are downgraded (`downgraded_from_confirmed = True`) and duplicate spans deduplicated.
   - **Draft Brief Grounding Gate:** `_normalize_draft_brief` + `_is_brief_field_grounded` verify every non-`"To be confirmed"` structured brief field against `source_text` and verified `confirmed_items` (including numeric & timeline checks). Any hallucinated field (e.g., `"5 pages"` or `"2 weeks"` on `"Build a modern website quickly"`) is deterministically reset to `"To be confirmed"` and logged under `verification_log.ungrounded_brief_fields`.
2. **Strict Provenance Separation (`CONFIRMED_SCOPE` vs. `USER_DECIDED` vs. `To be confirmed`):**
   - Locking a Quick Choice pill or inline decision sets deliverable status cleanly to `USER_DECIDED` (Deep Cobalt badge) rather than masquerading as verbatim source scope, and updates matching `"To be confirmed"` brief fields deterministically via `brief_field`.
3. **Explicit Opt-In Rule-Based Fallback (`backend/rule_scanner.py`, `POST /api/analyze/offline`):**
   - `/api/analyze` fails loudly with HTTP `502` on provider outage—never fabricating a brief silently. When a `502` or network failure occurs, users get an explicit **`Run Rule-Based Scan (AI Offline)`** button that flags exact vague words (`modern`, `simple`, `quickly`, `ASAP`) and essential gaps while keeping unstated fields `"To be confirmed"`.
4. **Abuse Protection & 24/7 VPS Routing (`api/index.py`, `backend/cli_providers.py`):**
   - Enforces sliding-window per-IP rate limiting (`ANALYZE_RATE_LIMIT_PER_MIN=20`, returning `HTTP 429` with `Retry-After`) and bounded systemd memory caps (`MemoryHigh=540M`, `MemoryMax=640M`).

---

## Changes Made vs. Original Round 1 Plan

- **Static SaaS Checklist → Domain-Agnostic Dynamic Decision Areas:** Infers `3–6` relevant areas per project and respects explicit exclusions (e.g., `"just for me"`, `"no patient login"`).
- **Plain Summary → Structured Accessible Brief + Grounding Gate:** Added 6 explicit `<textarea>` spec sections with `htmlFor`/`id`, amber `To be confirmed` markers, provenance separation (**Verified · User-Decided · To be confirmed**), and deterministic source grounding enforcement.
- **Single Text Inputs → 1-Click Quick Choices & Live Blocker Countdown:** Added trade-off option pills right inside cards and live open-blocker countdown on the Review tab.
- **Short-Prompt Single Deliverable → Multi-Workstream Deliverable Checklist:** Prompts emit `3–5` deliverables mapped to individual blockers even on short prompts.
- **Resilient Hosting & Opt-In Recovery:** Added 24/7 VPS `agy_cli` pool + OpenCode v2 HTTP fallback, rate limiting (`429`), permanent HTTPS endpoint via Tailscale Funnel (`https://claw-vm.tail17a078.ts.net/`), warm editorial studio UI (`by EliteClaw` + direct GitHub repository link), and opt-in offline rule-based scan on `502`.

---

## APIs, AI Models, Libraries & External Services Disclosed

- **Frontend Stack:** Next.js `15.3.4` (runtime `15.5.29`), React `19.1.0`, TypeScript `5.8.0`, Tailwind CSS `4.1.0`, `lucide-react` `0.511.0`.
- **Backend Stack:** Python 3, FastAPI (`>=0.115.0`), Pydantic (`>=2.9.0`), HTTPX (`>=0.27.2`), Uvicorn (`>=0.30.0`), `python-dotenv` (`>=1.0.1`), `pytest`, `pytest-asyncio`.
- **AI Models & Providers Used:**
  - **Primary (`agy_cli`):** Gemini 4 Hydrogen Low (`gemini-4-hydrogen-low`) via Antigravity CLI headless pool.
  - **Automatic Fallback (`opencode`):** `opencode/hy4-flash-free` via OpenCode v2 HTTP server (`/generate` with `/prompt` + `/wait` fallback).
  - **Optional HTTP Fallbacks (`backend/llm_client.py`):** Google Gemini API, Groq (`openai/gpt-oss-120b`), and OpenRouter (`nvidia/nemotron-3.5-lightning:free`) when configured in `.env`.
- **Infrastructure & Services:** GitHub Pages static export, Ubuntu 24.04 VPS (`systemd`), Tailscale Funnel (`claw-vm.tail17a078.ts.net`).
- **AI Coding Assistance Disclosure (General Rule 7):** AI coding assistants supported code generation, validator hardening, documentation, and test authoring, with all outputs tested and verified by the team.

---

## Privacy, Security & Human Oversight

- **Transient Processing (No Server Storage):** Requests are analyzed in memory and never stored in a database on the backend; a clear intake reminder warns users not to paste API keys, passwords, or regulated PII.
- **Per-IP Rate Limiting (`HTTP 429`):** Protects inference endpoints against automated floods via sliding-window throttling (`ANALYZE_RATE_LIMIT_PER_MIN`, `Retry-After: 60`).
- **Human-in-the-Loop Agency:** BriefReady separates verified source facts from user-locked choices (`USER_DECIDED`) and keeps unconfirmed details strictly marked `To be confirmed`, with reversible locks and editable fields across every tab.

---

## Evidence of Testing & Observed Iterations

### Automated Verification Suite

- **Backend unit, API, rate-limit, offline scan & prompt-coverage suite (`python -m pytest -q`):** **`55 passed`** across all 7 test modules (`tests/test_api.py`, `tests/test_auditor.py`, `tests/test_bridge.py`, `tests/test_cli_providers.py`, `tests/test_llm_client.py`, `tests/test_prompt_coverage.py`, `tests/test_verifier.py`), covering quote verification, Draft Brief grounding resets, HTTP `429` throttling, `POST /api/analyze/offline`, `"To be confirmed"` normalization, and honest `502`/`503` failure paths.
- **Frontend type-check, provenance & production builds:** `npx tsc --noEmit`, `GITHUB_PAGES=true npm run build`, VPS `next build`, and live Tailscale Funnel public-edge checks (`GET /`, `GET /api/health`, `POST /api/analyze` `200 OK` with `Cors: https://shazamalwayswin77.github.io`) all succeeded.

### Live End-to-End Prompt Test Matrix (Executed Against VPS Backend)

| Prompt Archetype | Latency | Verified Quotes | Deliverables | Key Verified Behavior |
|---|---:|---:|---:|---|
| `"Build a modern website quickly"` *(after multi-deliverable fix)* | `11.88s` | `2/2` (`0` rejected) | `4` (`BLOCKED`) | `timeline_deadline = "To be confirmed"`; `4` distinct workstreams (`Pages`, `Features`, `Visual UI`, `Content/Media/Hosting`) linked to separate `brief_field` blockers |
| `"Create a simple 2D arcade game"` | `12.71s` | `2/2` (`0` rejected) | `4` (`BLOCKED`) | Domain-specific game loop, controls, score & packaging deliverables; zero enterprise auth/SaaS bloat; `timeline_deadline = "To be confirmed"` |
| `"Build an offline-only bakery order tracker with real-time cloud inventory sync across stores."` | `14.20s` | `4/4` (`0` rejected) | `4` (`BLOCKED`) | Detected `1` verified contradiction (`offline-only` vs `real-time cloud inventory sync`) blocking `Sync & Storage Layer`; `brief_field = constraints_and_exclusions` |
| `"Build a 3-page clinic website (Home, Services, Contact form) launching by October 15. We will provide all logos and copy, with no patient login."` | `13.83s` | `5/5` (`0` rejected) | Extracted | Preserved stated date (`October 15`), pages (`Home, Services, Contact form`), exclusion (`No patient login`), and client responsibility; left unstated `target_users` as `"To be confirmed"` |
| `"Build a Chrome extension just for me that hides YouTube Shorts and shows a daily watch counter locally in the popup."` | `13.66s` | `4/4` (`0` rejected) | Extracted | Scoped cleanly to `Core Function`, `Target Browser & Sites`, `Trigger & UI`, `Permissions & Local Storage`; respected personal single-user constraint |

---

## Round 2 Named Improvements Delivered

1. **Strict Output Schema + Double Grounding Gates** (`backend/schemas.py`, `backend/verifier.py`, `backend/auditor.py`).
2. **Safe Timeout, Per-IP Rate Limit (`429`), Failover & Opt-In Rule Scan** (`backend/llm_client.py`, `backend/rule_scanner.py`, `api/index.py`).
3. **Accessible Beginner Review UX, `USER_DECIDED` Provenance & Prompt-Coverage Tests** (`BrandMark`, `IntakeView`, `ReviewConflictsTab`, `DeliverablesTab`, `EditableBriefTab`, `tests/test_prompt_coverage.py`).

---

## Team Member Contributions (Rule 14)

- **Aradhy Singh:** Repository maintainer (`shazamalwayswin77`), full-stack architecture, live VPS setup & deployment verification.
- **Abhay Singh:** Product workflow validation, prompt & UX testing, & Round 1 / Round 2 documentation coordination.

*(Detailed per-task individual role statements are submitted alongside the team portal entry.)*

---

## Known Limitations & Round 3 Roadmap

### Known Limitations (Round 2)
- Single-session browser state (export via Client Message / Full Brief `.md` / `SPEC.md`).
- Single-message intake per analysis run.
- Single-VPS CLI inference queue (`AgyStreamPool` serializes concurrent live requests through `asyncio.Lock` for zero-budget Round 2 hosting; production multi-tenant traffic switches via `.env` to pooled HTTP APIs in `backend/llm_client.py`).

### Planned Round 3 Improvements
1. **Persistent Project Memory:** Store analyzed briefs, locked decisions, and revision history in a lightweight database (`SQLite` / `Postgres`).
2. **Multi-Message Scope Drift & Dependency Tracker:** Add `POST /api/refine` follow-up ingestion to highlight scope drift, deadline shifts, and emerging conflicts against baseline specs.
3. **Collaborative Client Sign-Off Links:** Generate shareable client review links where stakeholders resolve remaining blockers cleanly via Quick Choices and export an approved scope lock.
