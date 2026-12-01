# SUGGESTIONS.md — CodeSentinel

> **Purpose of this document:** A repository for ideas, possible improvements, architecture alternatives, and deferred decisions.
>
> Suggestions are ideas, not approved work. According to `AGENTS.md` §19, if a new feature or improvement is discovered that is not strictly required for the current task, it should be recorded here instead of expanding `PLAN.md` silently.

---

## Statuses

`PROPOSED` · `REVIEW` · `ACCEPTED` · `REJECTED` · `IMPLEMENTED` · `DEFERRED`

---

## Format

### SUG-XXX — Title

**Status:** PROPOSED
**Problem:** What opportunity or problem exists?
**Proposal:** What could be done?
**Benefit:** Why does it improve CodeSentinel?
**Complexity:** Low / Medium / High
**Dependencies:** Required dependencies or prerequisites.

---

## Backlog

### SUG-001 — Local OSV Advisory Cache

**Status:** PROPOSED
**Problem:** Dependency vulnerability lookup in `engine/analyzers/dependencies/analyzer.py` currently depends on live network access to `https://api.osv.dev/v1/querybatch`.
**Proposal:** Cache previously retrieved OSV advisories locally under `~/.codesentinel/` with explicit TTL/refresh controls.
**Benefit:** Better offline behavior (aligned with `PROJECT.md` §5) and reduced repeated network requests.
**Complexity:** Medium
**Dependencies:** `DependencyAnalyzer` and `Dependency` persistence model.

---

### SUG-002 — Finding Evidence Graph

**Status:** PROPOSED
**Problem:** Correlated findings may involve multiple files, static analyzers, and AI detections with multi-hop relationships that flat lists obscure.
**Proposal:** Represent finding and evidence relationships as an interactive evidence graph backed by `engine/correlation/`.
**Benefit:** Better correlation explainability and root-cause visualization.
**Complexity:** Medium/High
**Dependencies:** Mature correlation model (`PROJECT.md` §13).

---

### SUG-003 — Scan Profiles

**Status:** PROPOSED
**Problem:** Different projects and developer workflows need different analyzer subsets, timeouts, or scan depths (e.g., excluding slow or network-bound steps).
**Proposal:** Allow reusable profiles such as Quick (AST + secrets), Standard (all local static), and Deep (static + AI differential).
**Benefit:** Better usability and predictable scan cost.
**Complexity:** Medium
**Dependencies:** Configurable analyzer selection on `ScanCreate` (`apps/backend/app/schemas/scan.py`).

---

### SUG-004 — Security Baselines

**Status:** PROPOSED
**Problem:** Existing repositories often contain accepted legacy findings that should not repeatedly surface as new regressions on every scan.
**Proposal:** Add baseline comparison between scans for the same project to distinguish newly introduced, persistent, and resolved findings.
**Benefit:** Makes CodeSentinel practical for tracking security regressions over time.
**Complexity:** Medium
**Dependencies:** Stable finding fingerprint/correlation identity across scans.

---

### SUG-005 — Developer-Focused Fix Workflow

**Status:** PROPOSED
**Problem:** Finding reports and AI terminal launches identify issues, but developers lack a structured workflow to track remediation inside the app.
**Proposal:** Combine finding status management, developer remediation notes, and optional AI-assisted patch previews with explicit user review.
**Benefit:** Moves CodeSentinel from pure detection toward an end-to-end remediation workflow.
**Complexity:** Medium
**Dependencies:** Finding status `PATCH` endpoint (Phase 21) and AI data boundary (`SECURITY.md` §3.3).

---

### SUG-006 — SSE Scan Events Replacing 1s Frontend Polling

**Status:** DEFERRED
**Problem:** `apps/desktop/src/app/scan/page.tsx` currently polls `GET /api/scans/{id}` and findings every `1000ms` via `usePolling`, creating redundant HTTP/SQLite read traffic while scans run.
**Proposal:** Expose a FastAPI Server-Sent Events (`text/event-stream`) endpoint `/api/scans/{scan_id}/events` driven by in-process async pub/sub from `BackgroundTasks`, replacing `usePolling` with `EventSource` and keeping polling as a reconnect fallback.
**Benefit:** Lower CPU/SQLite contention, instant progress/log updates, and cleaner UI state synchronization.
**Complexity:** Medium
**Dependencies:** SQLite WAL mode (`SEC-05`) and clean event serialization in `scan_service.py` / `ai_service.py`.

---

### SUG-007 — Interactive Dependency Graph (`/dependency-graph`)

**Status:** DEFERRED
**Problem:** `apps/desktop/src/app/dependency-graph/page.tsx` is currently a stubbed placeholder showing no real lockfile graph data.
**Proposal:** Parse direct and transitive edges from lockfiles (`package-lock.json`, `poetry.lock`, `Cargo.lock`, `go.mod`) into the `dependencies` table and render an interactive node-link graph highlighting vulnerable transitive paths.
**Benefit:** Surfaces blast radius and upgrade paths for vulnerable packages.
**Complexity:** High
**Dependencies:** Lockfile graph parser in `DependencyAnalyzer` and population of the `Dependency` ORM table.

---

### SUG-008 — Portfolio Security Metrics & Historical Trends (`/metrics`)

**Status:** DEFERRED
**Problem:** `apps/desktop/src/app/metrics/page.tsx` is currently a stubbed placeholder waiting for aggregate historical trend metrics.
**Proposal:** Add backend aggregation endpoints computing risk-score trajectories, severity breakdown over time, analyzer coverage, and mean-time-to-resolve across completed scans, and render charts in `/metrics`.
**Benefit:** Gives developers and capstone demos clear visibility into security posture improvements over multiple scans.
**Complexity:** Medium
**Dependencies:** Finding triage status timestamps (`SUG-010` / Phase 21) and multi-scan aggregation queries.

---

### SUG-009 — Local API Per-Session Auth Token

**Status:** REVIEW
**Problem:** FastAPI binds to `127.0.0.1:8000` with a CORS allowlist, but lacks an authentication token—meaning any local process or allowed origin can trigger scans or open `/api/terminal/ws` PTY sessions (`SECURITY.md` §4 `SEC-06`).
**Proposal:** Generate a random per-session token on backend/Tauri startup, pass it to the desktop shell securely, and require it via `Authorization: Bearer <token>` (or WebSocket subprotocol/header) on all `/api/*` endpoints except `/api/health`.
**Benefit:** Prevents unauthorized local processes or browser tabs from abusing PTY/scan endpoints.
**Complexity:** Medium
**Dependencies:** Tauri/dev startup coordination in `scripts/dev.sh` and `apps/desktop/src/lib/api.ts`.

---

### SUG-010 — Finding Triage & Audit Log

**Status:** PROPOSED
**Problem:** Once finding status transitions (`open`, `acknowledged`, `false_positive`, `resolved`) are persisted, there is no audit trail recording who/when/why a finding's status changed.
**Proposal:** Add a `finding_events` / audit log table recording status changes, rationales (e.g., false-positive justification), and optional AI triage explanations.
**Benefit:** Provides accountability and auditable compliance evidence for capstone/security reviews.
**Complexity:** Low/Medium
**Dependencies:** Finding status persistence and `PATCH /api/findings/{id}` endpoint (Phase 21).
