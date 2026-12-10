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

## Why BriefReady Doesn't Invent Facts

- **Quote & Brief Grounding Gate (`backend/verifier.py`, `backend/auditor.py`):** Matches every extracted quote verbatim back to exact spans in your request. Unverified claims are downgraded, fabricated conflicts are dropped, and any ungrounded detail inside the brief (such as `"5 pages"` or `"2 weeks"` on an unstated request) is automatically reset to **`To be confirmed`** and logged in **Verification Gate Log**.
- **Strict Provenance (`Confirmed` vs. `User-Decided` vs. `To be confirmed`):** Locking a **Quick choice** or custom answer unblocks deliverables under a distinct **User-Decided** badge so user decisions are never disguised as client facts.
- **Explicit Offline Fallback (`backend/rule_scanner.py`):** If AI inference is unavailable, the backend fails cleanly (`502`) and lets users trigger **Run Rule-Based Scan (AI Offline)** instead of silently returning invented text.
- **Privacy & Guardrails:** Requests are processed transiently in memory (no database storage), capped at `8,000` characters, rate-limited (`20 req/min` per IP), and paired with an intake privacy reminder.

---

## Changes Made vs. Round 1 Plan

- **Domain-Agnostic Decision Areas:** Replaced fixed checklist categories with `3–6` dynamic areas tailored to each request, respecting explicit exclusions (`"just for me"`, `"no patient login"`).
- **Grounded Brief + 1-Click Quick Choices:** Upgraded plain bullets into 6 accessible multi-line spec sections with **`To be confirmed`** defaults, brief grounding enforcement, and clickable trade-off choices on every gap.
- **Production Hosting & Editorial UI:** Added permanent HTTPS routing via Tailscale Funnel (`https://claw-vm.tail17a078.ts.net/`), warm paper studio UI (`by EliteClaw` + direct GitHub button), pinned workspace tabs, and an **All open decisions resolved** handoff flow.

---

## Tech Stack, Models & Disclosures

- **Frontend:** Next.js `15`, React `19`, TypeScript, Tailwind CSS `4`, `lucide-react`
- **Backend:** Python, FastAPI, Pydantic, HTTPX, Uvicorn (`python -m pytest -q`: **`55 passed`**)
- **AI Inference & Failover:**
  - **Primary (`agy_cli`):** `gemini-4-hydrogen-low` (persistent pre-warmed worker pool on VPS)
  - **Backup (`opencode`):** `opencode/hy4-flash-free` via local OpenCode HTTP server
  - **Optional Cloud APIs:** Standard Gemini, Groq, and OpenRouter adapters in `backend/llm_client.py` (switchable via `.env` for multi-tenant scaling)
- **AI Assistance Disclosure (Rule 7):** AI coding assistants supported code authoring, UI polish, and test writing; architecture, verification gates, deployment, and live checks were reviewed and verified by the team.

---

## Run Locally

```bash
cp .env.example .env                 # set a cloud API key or local CLI provider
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

- **Aradhy Singh (Technical Lead):** Full-stack architecture, quote & brief grounding gates, persistent CLI/failover backend, permanent VPS + Tailscale Funnel deployment, and editorial UI redesign.
- **Abhay Singh (Product & Research Lead):** Problem validation, end-to-end product workflow, prompt coverage & UX testing, and Round 1 / Round 2 documentation coordination.

**Planned Round 3 Improvements:**
1. **Persistent Project Memory:** Store brief versions and decision logs across sessions in SQLite or Postgres.
2. **Multi-Message Scope Drift Tracker (`POST /api/refine`):** Compare follow-up client messages against baseline scope to catch drift and contradictions.
3. **Collaborative Client Sign-Off Links:** Shareable review links where clients resolve open questions directly before kickoff.
