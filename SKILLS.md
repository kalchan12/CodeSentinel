# SKILLS.md — CodeSentinel

> **Purpose of this document:** a controlled registry of external skills, packages, tools, CLI utilities, libraries, and agent capabilities relevant to building CodeSentinel. It exists to stop agents from blindly installing dependencies, silently failing when a capability is unavailable, or duplicating tooling that's already in the project.

---

## 1. Why This Exists

CodeSentinel spans a wide range of technical domains:

```text
Frontend        Backend         Database
Security        Static Analysis AI
DevOps          Testing         UI/UX
Documentation   Git             Research
```

Agents will frequently need a capability they don't have by default. This file is the first place to check — before installing anything, before assuming a tool is unavailable, and before silently working around a missing capability.

---

## 2. Skill Categories

```text
Frontend
Backend
Database
Security
Static Analysis
AI
DevOps
Testing
UI/UX
Documentation
Git
Research
```

---

## 3. Skill Registry Entry Format

Every entry in §4 follows this template:

```text
## Skill: [Name]

Category:
[Category]

Purpose:
[What it provides]

Required For:
[Which project phase, per PLAN.md]

Installation:
[Command/package]

Package Manager:
npm / pip / uv / cargo / apt / binary / stdlib

Status:
Installed / Available / Missing / Manual / Planned / Superseded

Verification:
[How to verify]

Fallback:
[Alternative]

Notes:
[Important details]
```

---

## 4. Skill Registry

### Frontend

## Skill: Tauri v2

Category:
Frontend / Desktop

Purpose:
Native desktop shell for the CodeSentinel app (`apps/desktop/src-tauri/`); exposes `tauri-plugin-dialog` for local filesystem access with a smaller attack surface than Electron.

Required For:
PLAN.md Phase 2 — Application Shell / Phase 21 CSP hardening

Installation:
`@tauri-apps/cli` (`^2`) in `apps/desktop/package.json`; `tauri = "2"` and `tauri-plugin-dialog = "2"` in `apps/desktop/src-tauri/Cargo.toml`

Package Manager:
npm + cargo

Status:
Installed

Verification:
`npm run tauri -w @codesentinel/desktop -- --version`

Fallback:
Browser webview (`npm run dev -w @codesentinel/desktop`) for UI development when native Tauri shell is not launched.

Notes:
Requires a working Rust toolchain in addition to Node 20+.

---

## Skill: Next.js

Category:
Frontend

Purpose:
React framework (`16.3.1`, `output: export`) for the desktop app's UI, embedded in the Tauri webview.

Required For:
PLAN.md Phase 1–2 & all UI phases

Installation:
Declared in `apps/desktop/package.json` (`next: 16.3.1`)

Package Manager:
npm

Status:
Installed

Verification:
`npx next --version`

Fallback:
N/A — core to the frontend stack (`AGENTS.md` §7).

Notes:
Workspace scripts run via `npm run <script> -w @codesentinel/desktop`.

---

## Skill: React

Category:
Frontend

Purpose:
Component model (`react 19.2.8`, `react-dom 19.2.8`) for the UI.

Required For:
All UI phases

Installation:
Declared in `apps/desktop/package.json`

Package Manager:
npm

Status:
Installed

Verification:
`npm ls react -w @codesentinel/desktop`

Fallback:
N/A — core to the stack.

Notes:
None.

---

## Skill: Tailwind CSS

Category:
Frontend / UI-UX

Purpose:
Utility-first styling engine (`tailwindcss ^4`, `@tailwindcss/postcss ^4`) implementing the CodeSentinel design tokens in `apps/desktop/src/app/globals.css`.

Required For:
PLAN.md Phase 1 / Phase 21 Design System Unification

Installation:
Declared in `apps/desktop/package.json`

Package Manager:
npm

Status:
Installed

Verification:
`npm ls tailwindcss -w @codesentinel/desktop`

Fallback:
N/A — core to UI styling.

Notes:
Authoritative palette and typography tokens are defined in `DESIGN.md`.

---

## Skill: Radix UI / shadcn-style Primitives

Category:
Frontend / UI-UX

Purpose:
Accessible, unstyled Radix primitives (`@radix-ui/react-dialog`, `react-label`, `react-progress`, `react-select`, `react-separator`, plus `class-variance-authority`, `clsx`, `tailwind-merge`, `sonner`) skinned under `apps/desktop/src/components/ui/`.

Required For:
PLAN.md Phase 1 / Phase 21

Installation:
Declared in `apps/desktop/package.json`

Package Manager:
npm

Status:
Installed

Verification:
Check `apps/desktop/src/components/ui/`

Fallback:
N/A — already installed.

Notes:
Reuse existing `@/components/ui/*` primitives instead of adding duplicate UI components (`DESIGN.md` §5, `AGENTS.md` §8).

---

## Skill: lucide-react

Category:
Frontend / UI-UX

Purpose:
Bundled offline SVG icon library (`lucide-react ^0.454.0`). Required by `DESIGN.md` §4 so CodeSentinel works completely offline without external font/icon CDNs.

Required For:
PLAN.md Phase 21 — UI design-token & primitive unification

Installation:
Declared in `apps/desktop/package.json` (`lucide-react: ^0.454.0`)

Package Manager:
npm

Status:
Installed

Verification:
`npm ls lucide-react -w @codesentinel/desktop`

Fallback:
Inline SVG only if an icon does not exist in `lucide-react`.

Notes:
Replaces legacy Google Fonts `Material Symbols Outlined` CDN links and spans in `layout.tsx` and route pages.

---

## Skill: xterm.js (`@xterm/xterm`)

Category:
Frontend / Terminal

Purpose:
Browser/webview terminal emulator (`@xterm/xterm ^6.0.0` + `@xterm/addon-fit ^0.11.0`) powering `EmbeddedTerminal` and `TerminalDrawer` over `WS /api/terminal/ws`.

Required For:
Embedded interactive shell & AI CLI drawer

Installation:
Declared in `apps/desktop/package.json`

Package Manager:
npm

Status:
Installed

Verification:
`npm ls @xterm/xterm -w @codesentinel/desktop`

Fallback:
Standalone host terminal outside the desktop shell.

Notes:
Loaded dynamically on the client to avoid SSR execution (`apps/desktop/src/components/terminal/embedded-terminal.tsx`).

---

### Backend & Database

## Skill: FastAPI

Category:
Backend

Purpose:
Async, typed API framework (`fastapi>=0.115,<1.0`, `uvicorn[standard]>=0.30,<1.0`) and `BackgroundTasks` runner for local scans.

Required For:
PLAN.md Phase 10–21

Installation:
Declared in `pyproject.toml` (`pip install -e ".[dev]"`)

Package Manager:
pip (in `.venv`)

Status:
Installed

Verification:
`.venv/bin/python -c "import fastapi; print(fastapi.__version__)"`

Fallback:
N/A — core to backend architecture (`AGENTS.md` §7).

Notes:
Runs locally at `127.0.0.1:8000` with `/api` prefix.

---

## Skill: SQLAlchemy

Category:
Backend / Database

Purpose:
ORM (`sqlalchemy>=2.0,<2.1`) for the Project / Scan / Finding / RiskAssessment / Dependency / AIAnalysis relational model.

Required For:
PLAN.md Phase 10+

Installation:
Declared in `pyproject.toml`

Package Manager:
pip

Status:
Installed

Verification:
`.venv/bin/python -c "import sqlalchemy; print(sqlalchemy.__version__)"`

Fallback:
N/A — core to persistence layer.

Notes:
Must use discrete `SessionLocal()` contexts inside `BackgroundTasks` workers and `flag_modified()` when mutating JSON columns (`Scan.correlation`).

---

## Skill: Alembic

Category:
Backend / Database

Purpose:
Database schema migration tool (`alembic>=1.13,<2.0`) with migrations in `apps/backend/alembic/`.

Required For:
PLAN.md Phase 10 / Phase 21 schema updates

Installation:
Declared in `pyproject.toml`

Package Manager:
pip

Status:
Installed

Verification:
`.venv/bin/alembic --version`

Fallback:
FastAPI lifespan `Base.metadata.create_all(bind=engine)` handles fresh local SQLite initialization.

Notes:
Keep Alembic migrations aligned with SQLite for CI and local upgrades (Phase 21).

---

## Skill: SQLite

Category:
Database

Purpose:
Zero-Docker local relational database (`~/.codesentinel/codesentinel.db`) used as the system of record for projects, scans, findings, and risk assessments.

Required For:
All backend & desktop workflows (Zero-Docker architecture)

Installation:
Built into Python stdlib (`sqlite3`) + SQLAlchemy

Package Manager:
stdlib

Status:
Installed

Verification:
`.venv/bin/python -c "import sqlite3; print(sqlite3.sqlite_version)"`

Fallback:
Override DSN via `CODESENTINEL_DATABASE_URL` if needed.

Notes:
`PRAGMA foreign_keys=ON` is enabled in `apps/backend/app/db/session.py`; `PRAGMA journal_mode=WAL` is tracked in Phase 21 (`SEC-05`).

---

## Skill: ReportLab

Category:
Backend / Reporting

Purpose:
Generates audit-grade multi-page PDF security reports directly from scan findings (`apps/backend/app/services/report_service.py`).

Required For:
PLAN.md Phase 17 — Reporting Engine

Installation:
Declared in `pyproject.toml` (`reportlab>=4.0,<6.0`)

Package Manager:
pip

Status:
Installed

Verification:
`.venv/bin/python -c "import reportlab; print(reportlab.__version__)"`

Fallback:
JSON/HTML report exports (`/api/reports/{scan_id}/export/{json,html}`).

Notes:
Pure-Python library requiring no Cairo/Pango system packages.

---

### Static Analysis / Security

## Skill: Semgrep

Category:
Static Analysis / Security

Purpose:
Rule-based SAST engine (`SemgrepAnalyzer` in `engine/analyzers/semgrep/`), running bundled local rules under `engine/analyzers/semgrep/rules/`.

Required For:
PLAN.md Phase 13 — Analysis Engine

Installation:
`pip install -e ".[analyzers]"` (`semgrep>=1.70,<2.0` in `pyproject.toml` optional-dependencies)

Package Manager:
pip

Status:
Available

Verification:
`.venv/bin/semgrep --version`

Fallback:
`TreeSitterAnalyzer` and `ConfigurationAnalyzer` remain functional if Semgrep binary is missing; `/api/analyzers` reports `offline` when absent.

Notes:
Executed via subprocess argument list (no `shell=True`). Path configurable via `CODESENTINEL_SEMGREP_PATH`.

---

## Skill: Gitleaks

Category:
Static Analysis / Security

Purpose:
Secret detection across repository files (`GitleaksAnalyzer` in `engine/analyzers/gitleaks/` using `--no-git --redact`).

Required For:
PLAN.md Phase 13

Installation:
`./scripts/install_gitleaks.sh` (installs binary to `~/.local/bin/gitleaks`)

Package Manager:
manual binary / install script

Status:
Available

Verification:
`gitleaks version` (or `~/.local/bin/gitleaks version`)

Fallback:
Other static analyzers continue running; `/api/analyzers` reports `offline` when binary is missing.

Notes:
Always invoke with `--redact` so raw secret material is never persisted or logged (`SECURITY.md` §3.2).

---

## Skill: OSV (`DependencyAnalyzer`)

Category:
Static Analysis / Security (Dependencies)

Purpose:
Parses `requirements.txt`, `Pipfile`, `package.json`, `package-lock.json`, `go.mod`, `Cargo.lock`, `poetry.lock` and queries `https://api.osv.dev/v1/querybatch` via `httpx` for known CVEs.

Required For:
PLAN.md Phase 13

Installation:
`httpx>=0.27,<1.0` declared in `pyproject.toml`

Package Manager:
pip

Status:
Installed

Verification:
`pytest tests/unit/test_dependencies_analyzer.py`

Fallback:
Offline environments degrade gracefully to an `info`-level finding without failing the scan (`PROJECT.md` §5).

Notes:
Local advisory cache is tracked in `SUGGESTIONS.md` (`SUG-001`).

---

## Skill: Tree-sitter

Category:
Static Analysis

Purpose:
Language-agnostic AST parsing (`TreeSitterAnalyzer` in `engine/analyzers/tree_sitter/`) for custom structural security checks.

Required For:
PLAN.md Phase 13

Installation:
`pip install -e ".[analyzers]"` (`tree-sitter>=0.23,<1.0`, `tree-sitter-language-pack>=0.10,<1.0` in `pyproject.toml`)

Package Manager:
pip

Status:
Available

Verification:
`.venv/bin/python -c "import tree_sitter; print(tree_sitter.__file__)"`

Fallback:
Analyzer raises `AnalyzerNotAvailableError` / skips cleanly when optional extra is not installed.

Notes:
None.

---

### AI

## Skill: Google Antigravity CLI (`agy`)

Category:
AI

Purpose:
Default local AI CLI agent for deep codebase security reasoning, multi-file vulnerability scanning (`POST /api/projects/{id}/ai-scan`), and interactive terminal remediation (`WS /api/terminal/ws`).

Required For:
PLAN.md Phase 16 & Phase 20 — AI Engine

Installation:
Host-level CLI binary on `PATH` or `~/.local/bin/agy`

Package Manager:
external binary

Status:
Available

Verification:
`GET /api/ai/status` or `agy --help`

Fallback:
Switch provider to `opencode`, `OpenAICompatAIProvider`, or disable AI completely (`PROJECT.md` §6).

Notes:
Supports `--model` selection (`default`, `gemini-2.5-pro`, `gemini-2.5-flash`) and `--output-format json` in `apps/backend/app/services/ai_service.py`.

---

## Skill: OpenCode (`opencode`)

Category:
AI

Purpose:
Local AI coding agent CLI supporting Claude, GPT, Gemini, and Ollama models for codebase security scans and interactive terminal remediation.

Required For:
PLAN.md Phase 16 & Phase 20 — AI Engine

Installation:
Host-level CLI binary (`~/.opencode/bin/opencode` or `~/.local/bin/opencode`) + `opencode auth`

Package Manager:
external binary

Status:
Available

Verification:
`GET /api/ai/status` or `opencode --version`

Fallback:
Default to `agy`, `OpenAICompatAIProvider`, or deterministic static analysis without AI.

Notes:
`ai_service.check_opencode_credentials()` verifies `~/.local/share/opencode/auth.json` or provider API key env vars before launching headless scans so unauthenticated scans fail fast.

---

## Skill: Local / OpenAI-Compatible Inference (`OpenAICompatAIProvider`)

Category:
AI

Purpose:
Provider-independent HTTP client (`engine/ai/provider.py`) supporting Ollama, LM Studio, vLLM, or OpenAI-compatible endpoints when `CODESENTINEL_AI_API_KEY` is configured.

Required For:
PLAN.md Phase 16 — AI Engine

Installation:
Built into `engine/ai/` (uses `httpx`)

Package Manager:
pip (via `httpx`)

Status:
Installed

Verification:
`pytest tests/unit/test_ai_provider.py tests/unit/test_ai_module.py`

Fallback:
`NoopAIProvider` (default when unconfigured).

Notes:
Controlled via `CODESENTINEL_AI_API_KEY`, `CODESENTINEL_AI_BASE_URL`, `CODESENTINEL_AI_MODEL`, `CODESENTINEL_AI_TIMEOUT`.

---

### DevOps & Testing

## Skill: GitHub Actions

Category:
DevOps

Purpose:
CI pipeline (`.github/workflows/ci.yml`) for `ruff`, `pytest`, frontend `typecheck`, `lint`, and `build`.

Required For:
Ongoing CI / PLAN.md Phase 21 alignment

Installation:
`.github/workflows/ci.yml`

Package Manager:
N/A

Status:
Installed

Verification:
Check workflow run status on GitHub Actions

Fallback:
Local checks (`pytest`, `ruff check .`, `npm run typecheck -w @codesentinel/desktop`, `npm run build -w @codesentinel/desktop`).

Notes:
`ci.yml` still contains legacy PostgreSQL/Redis services; updating it for Zero-Docker SQLite is tracked in `PLAN.md` Phase 21.

---

## Skill: Pytest & Ruff

Category:
Testing / Linting

Purpose:
Backend & engine test runner (`pytest>=8.2,<9.0`, `pytest-asyncio>=0.23,<1.0`) and linter/formatter (`ruff>=0.6,<1.0`).

Required For:
All backend/engine phases & Phase 21 verification

Installation:
`pip install -e ".[dev]"`

Package Manager:
pip

Status:
Installed

Verification:
`.venv/bin/pytest --version && .venv/bin/ruff --version`

Fallback:
N/A — standard Python dev tooling.

Notes:
Tests reside in `tests/unit/`, `tests/integration/`, and `tests/security/`.

---

## Skill: Playwright

Category:
Testing

Purpose:
End-to-end testing (`@playwright/test ^1`) of desktop web UI flows.

Required For:
PLAN.md Phase 19

Installation:
Declared in `apps/desktop/package.json` devDependencies (`npx playwright install` for browsers)

Package Manager:
npm

Status:
Installed

Verification:
`npm ls @playwright/test -w @codesentinel/desktop`

Fallback:
Manual UI verification + `npm run typecheck && npm run lint && npm run build`.

Notes:
Run via `npm run e2e -w @codesentinel/desktop`.

---

### Superseded Technologies (Historical Reference)

## Skill: PostgreSQL / Redis / Celery / Docker Compose

Category:
Database / Jobs / DevOps

Purpose:
Original multi-container database and worker stack from Phase 0–12.

Required For:
Superseded on 2026-08-31 by Zero-Docker SQLite + FastAPI `BackgroundTasks` (`PROJECT.md` §25).

Installation:
N/A — `docker-compose.yml` was removed.

Package Manager:
N/A

Status:
Superseded

Verification:
N/A

Fallback:
SQLite + FastAPI `BackgroundTasks` (active architecture).

Notes:
`psycopg`, `celery`, and `redis` still appear in `pyproject.toml` and `.github/workflows/ci.yml`; their cleanup is scheduled in `PLAN.md` Phase 21.

---

## 5. Skill Discovery Workflow

When an agent needs a capability it doesn't currently have:

1. Check this file (§4) — is it already registered?
2. Check whether the project already has it installed (`npm ls`, `.venv/bin/pip list`, etc.).
3. Check the project's existing package manager before reaching for a new one.
4. Prefer official/first-party packages over third-party wrappers.
5. Verify compatibility with the existing stack.
6. Install only if appropriate — see §8 if it can't be installed automatically.

**Preferred package managers:**

```text
Frontend:  npm (root workspaces + package-lock.json)
Python:    pip (inside project .venv)
Rust:      cargo (apps/desktop/src-tauri)
System:    apt — only when strictly necessary
```

---

## 6. NPM / Package Skills

Before installing a new frontend dependency, check whether the project already covers the need:

```text
npm ls -w @codesentinel/desktop
```

Do not install a second library that duplicates functionality already provided by an existing dependency (e.g., two icon sets alongside `lucide-react`, two toast libraries alongside `sonner`).

---

## 7. Python Skills

Before installing a new Python dependency:

```text
Check pyproject.toml
Check .venv/bin/pip list
```

Do not install Python packages globally on the host — everything should go through the project's `.venv` and `pyproject.toml`.

---

## 8. Tool Unavailable Protocol

**This is critical.** If a required skill cannot be installed/imported automatically:

**Do not pretend it succeeded.** Report exactly this shape:

```text
Skill unavailable.

Required:
[Skill]

Reason:
[Why installation/import failed]

Manual installation required:
[Exact command or package]

Please install it manually and tell me when it is available.
```

Then **pause** the affected work if the skill is essential to the current task. Do not fake output, stub around it silently, or mark the task done.

---

## 9. Manual Installation Format

When a tool needs manual developer installation, provide exactly:

```text
Tool
Purpose
Exact installation command
Verification command
Expected result
```

Example:

```text
Tool:
Gitleaks

Install:
./scripts/install_gitleaks.sh

Verify:
~/.local/bin/gitleaks version
```

---

## 10. Security Rules for New Dependencies

Before adding any dependency, check:

- Official source (not a typosquatted/unofficial fork).
- Maintenance status (recent commits/releases).
- Security reputation (known CVEs, advisories).
- License compatibility with the project.
- Package provenance (who publishes it).
- What permissions/access it requires.
- Whether it executes external code (postinstall scripts, etc.) — treat with extra scrutiny.

Avoid suspicious or poorly-maintained packages even if they'd save time short-term.

---

## 11. Skill Update Rule

Update this file whenever a skill is:

- Installed
- Removed
- Replaced
- Superseded
- Newly discovered as needed
- Blocked (and why)

Keep entries' `Status` field accurate — this file should reflect reality, not aspiration.

---

## 12. Skill Request Format

If an agent determines it needs a new skill not yet in the registry, report it in this format before acting:

```text
Skill Request

Name:
Purpose:
Why needed:
Preferred source:
Installation:
Security considerations:
Alternative:
Blocking:
Yes / No
```

---

## 13. Final Principle

SKILLS.md is a **capability registry**, not a random dependency list. Use it to answer:

- What capabilities are already available?
- What capabilities are missing?
- How can a missing capability be safely acquired?
- What should happen if it can't be acquired automatically?
