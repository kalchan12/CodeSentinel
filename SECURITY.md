# SECURITY.md — CodeSentinel

> **Authority:** Authoritative security engineering policy, trust model, boundary rules, and open hardening backlog for CodeSentinel.

---

## 1. Security Objective

CodeSentinel is a local-first security analysis platform that ingests and inspects **untrusted, potentially malicious source code** (local directories and cloned GitHub repositories) and optionally invokes local AI CLIs or OpenAI-compatible inference endpoints. Security controls must protect:

1. **The host machine** from arbitrary code execution, command injection, path traversal, and SSRF.
2. **Sensitive developer data** (discovered secrets, source code snippets, API keys) from leaking into logs, exports, or external services.
3. **Local IPC & API surfaces** (FastAPI HTTP/WebSocket endpoints and Tauri native commands/WebView) from abuse by untrusted content or unauthorized local processes.

---

## 2. Trust Model

### Trusted

- CodeSentinel application code (`apps/backend`, `apps/desktop`, `engine/`)
- Explicit user-provided configuration in `.env` / `CODESENTINEL_*` environment variables
- Local SQLite database (`~/.codesentinel/codesentinel.db`) when protected by host filesystem permissions

### Untrusted

- All scanned repository contents (source files, lockfiles/manifests, configuration files)
- Repository filenames, directory names, and symlink targets
- Git history, commit messages, branch names, and remote URLs
- External advisory responses (`api.osv.dev`)
- AI CLI / LLM outputs (`agy`, `opencode`, `OpenAICompatAIProvider`)
- User-supplied HTTP/WebSocket inputs at API boundaries (`apps/backend/app/api/routes/*`)

---

## 3. Core Security Rules

### 3.1 Untrusted Repository Handling

1. **Never execute scanned repository code directly on the host.** All built-in analyzers (`semgrep`, `gitleaks`, `tree_sitter`, `dependencies`, `configuration`, `git`) perform static inspection only.
2. **Treat paths, filenames, and manifests as untrusted.** Normalize and verify paths stay within the intended project root; guard against symlink traversal and oversized/binary files.
3. **No `shell=True`.** All subprocess invocations (`semgrep`, `gitleaks`, `git`, `agy`, `opencode`) must pass explicit argument lists (`subprocess.run([...])` / `asyncio.create_subprocess_exec(*cmd)`), bounded timeouts, and validated arguments.
4. **URL validation / SSRF prevention:** Remote repositories must use `http://` or `https://` URLs only (enforced in `project_service.py` and `engine/core/source.py`), avoiding `file://`, `ssh://`, `ext::`, and private/metadata IP ranges.

### 3.2 Secret Redaction & Logging

1. **Redact secrets at the source.** `GitleaksAnalyzer` passes `--redact` so raw secret material is not emitted into JSON reports or persisted to SQLite.
2. **Never log credentials or secret values** (full or partial), API keys (`CODESENTINEL_AI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, etc.), or auth files (`~/.local/share/opencode/auth.json`).
3. **No secrets in source control.** `.env` is gitignored; `.env.example` documents configuration keys with empty/placeholder values only.

### 3.3 AI Data Boundary

1. **AI is strictly optional.** Deterministic static scanning and reporting must work offline without any AI provider.
2. **Bounded context:**
   - `engine/ai/` (`AIAnalyzer`) sends targeted finding summaries/snippets rather than dumping arbitrary host files.
   - `apps/backend/app/services/ai_service.py` limits discovery via `discover_project_source_files` (ignoring `.git`, `.venv`, `node_modules`, lockfiles, etc.) and verifies credentials via `check_opencode_credentials()` before spawning `opencode`.
3. **AI output is untrusted.** Parsed findings from `agy` / `opencode` are normalized and validated into canonical `Finding` rows; AI output must never automatically execute shell commands or modify repository files without explicit user action in the interactive terminal.

### 3.4 PTY / Terminal & Tauri IPC Boundaries

1. **PTY WebSocket (`/api/terminal/ws`):** Spawns interactive shells (`bash`, `sh`) or AI CLIs (`opencode`, `agy`) via `PTYSession` (`apps/backend/app/services/pty_service.py`). Command selection and `cwd` resolution must be strictly allowlisted and bounded.
2. **Tauri Desktop Shell (`apps/desktop/src-tauri/`):**
   - Exposes `tauri-plugin-dialog` for native directory picking and Tauri commands `healthy` and `analyze_project` (`src/lib.rs`).
   - WebView Content Security Policy (`app.security.csp` in `tauri.conf.json`) must restrict script/style/connect sources to local origins only.

---

## 4. Open Security Hardening Items (Tracked in `PLAN.md` Phase 21)

The following concrete vulnerabilities and hardening gaps were verified in the current codebase and must be addressed in Phase 21:

| ID | Area / File | Verified Current Gap / Status | Required / Applied Hardening |
|---|---|---|---|
| `SEC-01` | `apps/backend/app/api/routes/terminal.py` | **Partially Hardened (token check tracked under `SEC-06`)**: `shlex.split` passthrough removed, `Origin` header checked against `settings.cors_origin_list`, `cwd` constrained to `workspace_root` / registered `Project.local_path`, `rows`/`cols`/`prompt` clamped. | Enforce `ALLOWED_COMMANDS` keys (`1008` on violation), `Origin` & `cwd` validation (`1008` on violation), dimension/prompt clamping; per-session local WS token tracked with `SEC-06`. |
| `SEC-02` | `apps/backend/app/api/routes/reports.py` | **Hardened**: `export_report_html` escapes all dynamic values via `html.escape(..., quote=True)`; `export_report_pdf` sanitizes slug to `[a-z0-9_-]`. | Regression tested in `tests/security/test_hardening.py`. |
| `SEC-03` | `engine/core/source.py`, `apps/backend/app/services/project_service.py` | **Hardened**: Rejects `-` prefix, localhost/private/loopback/link-local/reserved IPs & DNS rebinding targets, forbidden system roots (`/`, `/etc`, `/proc`, `/sys`, `/dev`, `/boot`); `git clone` passes `-c protocol.ext.allow=never` and `--`. | Regression tested in `tests/security/test_hardening.py` and `tests/security/test_input_abuse.py`. |
| `SEC-04` | `apps/desktop/src-tauri/tauri.conf.json` | **Hardened**: Configured explicit restrictive WebView CSP (`default-src 'self'`, local FastAPI HTTP/WS `connect-src`, `object-src 'none'`, `base-uri 'self'`). | Regression tested in `tests/security/test_hardening.py`. |
| `SEC-05` | `apps/backend/app/db/session.py` | **Hardened**: Enabled `PRAGMA journal_mode=WAL` and `PRAGMA busy_timeout=5000` alongside `PRAGMA foreign_keys=ON`. | Verified in SQLite connection hook. |
| `SEC-06` | `apps/backend/app/main.py` & `apps/desktop/src/lib/api.ts` | **Open**: Local API binds to `127.0.0.1:8000` with CORS allowlist, but has no per-session local auth token (any local process or allowed origin can invoke `/scans` or `/terminal/ws`). | Design and enforce a local per-session bearer/query token (`SUG-009` / Phase 21 review). |
| `SEC-07` | `apps/backend/app/api/routes/scans.py` & `app/models/finding.py` | **Hardened**: Added `FindingStatus` enum (`open`, `acknowledged`, `false_positive`, `resolved`), `Finding.status` column + SQLite lifespan migration, `status` filtering, and `PATCH /api/findings/{finding_id}`. | Schema/model validated in `tests/security/test_hardening.py`. |

---

## 5. Security Regression Testing

Security tests live in `tests/security/` (`tests/security/test_input_abuse.py` and `tests/security/test_hardening.py`) alongside unit tests (`tests/unit/test_source.py`, `test_gitleaks_analyzer.py`, `test_pty_and_ai_service.py`). Every hardening fix (`SEC-01`–`SEC-07`) must add corresponding regression tests covering traversal, SSRF, HTML escaping, command allowlisting, and secret redaction.
