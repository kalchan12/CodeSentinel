# STATE.md — CodeSentinel

> **Purpose:** Single factual snapshot of what is currently implemented, verified, stubbed, or drifted in the CodeSentinel repository. Always verify against actual files before assuming a feature exists.

---

## 1. Runtime & Architecture Snapshot

- **Architecture:** Zero-Docker, local-first desktop & API stack (PostgreSQL, Redis, Celery, and `docker-compose.yml` were removed on 2026-08-31).
- **Desktop Shell:** Tauri v2 (`apps/desktop/src-tauri/`) wrapping a Next.js `16.3.1` + React `19.2.8` + TypeScript + Tailwind CSS v4 frontend (`apps/desktop/src/`).
- **Backend API:** FastAPI (`apps/backend/app/main.py`) mounted at `/api`, executing long-running static and AI scans asynchronously via FastAPI `BackgroundTasks`.
- **Persistence:** Local SQLite database at `~/.codesentinel/codesentinel.db` (`apps/backend/app/config.py`, `apps/backend/app/db/session.py`) with `PRAGMA foreign_keys=ON` and tables auto-created via FastAPI lifespan (`Base.metadata.create_all`).
  - ORM Models (`apps/backend/app/models/`): `Project`, `Scan`, `Finding`, `RiskAssessment`, `Dependency` (provisioned), `AIAnalysis` (provisioned).
- **Shared Contract:** `packages/shared/typescript/src/index.ts` (`@codesentinel/shared`) mirrors backend Pydantic schemas (`apps/backend/app/schemas/`).

---

## 2. Implemented Backend Capabilities

### API Routes (`apps/backend/app/api/routes/`)

| Module | Implemented Endpoints | Status |
|---|---|---|
| `health.py` | `GET /api/health`, `GET /api/analyzers` | Implemented |
| `projects.py` | `GET /api/projects`, `POST /api/projects`, `GET /api/projects/{project_id}`, `GET /api/projects/{project_id}/scans`, `DELETE /api/projects/{project_id}` | Implemented (with multi-table cascade cleanup) |
| `scans.py` | `POST /api/projects/{project_id}/scans`, `GET /api/scans/{scan_id}`, `GET /api/scans/{scan_id}/findings`, `GET /api/findings`, `GET /api/scans/{scan_id}/assessment` | Implemented (no `PATCH` finding status or scan cancel endpoint yet) |
| `reports.py` | `GET /api/reports/{scan_id}/summary`, `GET /api/reports/{scan_id}/export/json`, `GET /api/reports/{scan_id}/export/html`, `GET /api/reports/{scan_id}/export/pdf` | Implemented (ReportLab PDF generation in `report_service.py`) |
| `terminal.py` | `WS /api/terminal/ws` | Implemented (PTY via `pty_service.py` for `bash`, `sh`, `opencode`, `agy`) |
| `ai.py` | `GET /api/ai/status`, `POST /api/projects/{project_id}/ai-scan`, `GET /api/scans/{scan_id}/comparison`, `GET /api/projects/{project_id}/scan-comparison` | Implemented (`agy` default + `opencode` with `check_opencode_credentials()`, model selection, `differential_service.py`) |

### Analysis Engine (`engine/`)

- **Core Pipeline (`engine/core/`):** `Analyzer` ABC, `AnalyzerRegistry`, `AnalysisOrchestrator`, `ProjectSourceResolver` (local dir + shallow `git clone` to `~/.codesentinel/workspace/<project_id>`).
- **Registered Analyzers (`engine/analyzers/__init__.py`, all `implemented = True`):**
  - `semgrep` (`SemgrepAnalyzer` + bundled rules under `engine/analyzers/semgrep/rules/`)
  - `gitleaks` (`GitleaksAnalyzer`, `--no-git --redact`)
  - `tree_sitter` (`TreeSitterAnalyzer`)
  - `dependencies` (`DependencyAnalyzer`, lockfile parsing + `api.osv.dev` batch query with offline graceful degradation)
  - `configuration` (`ConfigurationAnalyzer`)
  - `git` (`GitAnalyzer`)
  - `mock` (`MockAnalyzer`, excluded from `/api/analyzers`)
  - `ai` (`AIAnalyzer` in `engine/ai/`, backed by `NoopAIProvider` or `OpenAICompatAIProvider`)
- **Post-Processing:** `FindingNormalizer` (`engine/normalization/`), `FindingCorrelator` (`engine/correlation/correlate.py`), `RiskEngine` (`engine/risk/scoring.py`, `codesentinel-risk-v1`).

---

## 3. Implemented UI Screens vs. Stubs (`apps/desktop/src/app/`)

### Implemented & API-Wired

- `/` (`page.tsx`): Redirects to `/overview`.
- `/overview`: Portfolio dashboard, security score gauge, severity distribution, recent findings, project overview table.
- `/projects`: Projects & Scans hub, `NewProjectDialog`, `NewScanDialog`, `ProjectDetail`, permanent Project Deletion confirmation modal.
- `/scan`: Active static scan matrix (`RunningScanView`), active AI scan view (`RunningAIScanView`), `LiveVulnerabilityIDE`, completed scan dashboard, and `DifferentialComparisonView`. Polls via `usePolling` at `1000ms` (`POLL_INTERVAL_MS = 1000`).
- `/finding`: Cross-scan Findings Explorer + Single Finding Detail view with snippet highlighting, AI terminal launch buttons, and metadata panel.
- `/dependencies`: Dependency findings view filtered from `/api/scans/{id}/findings?category=dependency`.
- `/secrets`: Secrets findings view filtered from `/api/scans/{id}/findings?category=secrets` with masked display.
- `/configuration`: Configuration findings view filtered from `/api/scans/{id}/findings?category=configuration`.
- `/reports`: Compliance posture summary and ReportLab PDF export trigger.
- `/ai-analysis`: AI provider (`agy`/`opencode`) & model selector, AI scan launcher, insights list, and cross-engine differential benchmark tab.
- `/analyzer-status`: Live status cards from `GET /api/analyzers`.
- Global `TerminalDrawer` + `EmbeddedTerminal` (`@xterm/xterm` + `@xterm/addon-fit` over `WS /api/terminal/ws`).

### Stubbed, Client-Only, or Incomplete

- `/dependency-graph` (`apps/desktop/src/app/dependency-graph/page.tsx`): **Preview/planned placeholder** linking to `/dependencies`.
- `/metrics` (`apps/desktop/src/app/metrics/page.tsx`): **Preview/planned placeholder** linking to `/overview`.
- `/settings` (`apps/desktop/src/app/settings/page.tsx`): Persists client preferences (`codesentinel.settings.v1` in `localStorage`) and displays live `GET /api/ai/status` health for `agy`/`opencode`; no backend `/api/settings` endpoint exists yet.
- **Tauri Rust Bridge (`apps/desktop/src-tauri/src/lib.rs`):** `tauri_plugin_dialog` is initialized and `healthy` returns `"ok"`, while `analyze_project` is a **stub** returning zero findings (`TODO` comment).

---

## 4. Phase 21 Alignment & Remaining Open Items

### UI / Design System (Aligned)
- **Resolved:** `apps/desktop/src/app/layout.tsx`, `globals.css`, `packages/shared/typescript/src/index.ts`, `apps/desktop/src/lib/format.ts`, `@/components/ui/*`, `AppShell`, and all routes now use `DESIGN.md` semantic tokens, offline `lucide-react` icons (zero Google Fonts icon CDN), `font-sans`/`font-mono`, responsive mobile navigation, and `PATCH /api/findings/{finding_id}` triage persistence.
- Verified with `tsc --noEmit` (0 errors), `eslint` (0 errors, 0 warnings), and `next build` (17/17 static pages).

### Security Hardening Status
- **Resolved (`SEC-01`–`SEC-05`, `SEC-07`):** See `SECURITY.md` §4 for details on `terminal.py`, `reports.py`, `source.py`, `tauri.conf.json` CSP, SQLite WAL mode, and `PATCH /api/findings/{finding_id}` + `alembic/versions/0002_add_finding_status.py`.
- **Remaining (`SEC-06`):** Per-session local API/WebSocket auth token is deferred (`SUG-009`).

### CI, Packaging & Scripts Alignment
- **Aligned (Zero-Docker SQLite):** `.github/workflows/ci.yml`, `pyproject.toml`, `scripts/setup.sh`, `scripts/test.sh`, `apps/backend/app/tasks.py`, `apps/backend/app/events.py`, `tests/conftest.py`, and `tests/integration/*.py` are aligned to local SQLite + FastAPI `BackgroundTasks` (removed `psycopg`, `celery`, `redis`, and Postgres/Redis CI services).
- Added `apps/backend/alembic/versions/0002_add_finding_status.py` and updated `apps/backend/alembic.ini` (`%(here)s`) so `alembic -c apps/backend/alembic.ini upgrade head` runs against SQLite from repository root.

---

## 5. Development & Verification Environment

- **Python:** Virtualenv (`.venv`) with `pytest` (`tests/unit/`, `tests/integration/`, `tests/security/`) and `ruff`.
- **Desktop / TypeScript:** `npm run typecheck -w @codesentinel/desktop`, `npm run lint -w @codesentinel/desktop`, `npm run build -w @codesentinel/desktop`, `npm run e2e -w @codesentinel/desktop`.
- **Dev Runner:** `./scripts/dev.sh` launches `uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload` and `npm run tauri dev -w @codesentinel/desktop`.
