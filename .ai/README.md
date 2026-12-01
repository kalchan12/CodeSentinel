# CodeSentinel AI Grounding Context (Redirect)

> **Important:** All canonical AI-grounding documents live at the **repository root**, not inside `.ai/`.
> Stale duplicates previously in `.ai/` (which referenced the superseded PostgreSQL/Redis/Celery/Docker Compose stack and earlier phases) have been removed so agents cannot read conflicting context.

## Canonical Root Documents

| File | Role |
|---|---|
| [`../PROJECT.md`](../PROJECT.md) | What CodeSentinel is, Zero-Docker SQLite + `BackgroundTasks` architecture, scope, core invariants, and Decision Log. |
| [`../STATE.md`](../STATE.md) | Verified current snapshot of the codebase (implemented API routes, analyzers, UI screens vs. stubs, and open drift). |
| [`../PLAN.md`](../PLAN.md) | Living execution plan, phase history, active task (Phase 21), and dependencies. |
| [`../AGENTS.md`](../AGENTS.md) | Operating rules, workflow, escalation gates, and documentation-sync rules for AI agents. |
| [`../SECURITY.md`](../SECURITY.md) | Threat model, trust boundaries, PTY/Tauri rules, and open security hardening items. |
| [`../DESIGN.md`](../DESIGN.md) | Authoritative UI/UX design system (palette, typography, offline `lucide-react` icons, `@/components/ui/*` primitives, accessibility). |
| [`../SKILLS.md`](../SKILLS.md) | Package, CLI, and tool capability registry (`Installed` / `Available` / `Superseded`). |
| [`../SUGGESTIONS.md`](../SUGGESTIONS.md) | Deferred ideas and architectural proposals (`SUG-001`–`SUG-010`). |

Do **not** recreate parallel grounding files inside `.ai/`. Read and update the root files directly.
