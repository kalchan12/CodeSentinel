# DESIGN.md — CodeSentinel

> **Authority:** Single authoritative UI/UX design specification for CodeSentinel (reconciling `PROJECT.md` §19). Every frontend change in `apps/desktop/` and `packages/shared/` must conform to this specification.
>
> **Status:** Accepted (Target Spec) — alignment of legacy `globals.css`, `@codesentinel/shared`, `format.ts`, and `material-symbols-outlined` usages to this spec is tracked in `PLAN.md` Phase 21.

---

## 1. Design Direction

**Modern, professional, developer-oriented, security-focused, subtly cyberpunk.**

Priority order:

1. **Usability & clarity** — dense security telemetry must remain scannable at a glance.
2. **Accessibility** — high-contrast text, keyboard navigation, visible focus rings, never color-only status.
3. **Security-tool credibility** — reference feel: modern IDE + GitHub Security + professional security tooling.
4. **Subtle cyberpunk character** — disciplined violet/cyan accents and restrained scanline/glow details; avoid gaming UI, excessive neon, or decorative clutter.

---

## 2. Authoritative Color Palette

All surfaces, borders, brand accents, and severity indicators must resolve through semantic CSS variables in `apps/desktop/src/app/globals.css` and shared helpers in `packages/shared/typescript/src/index.ts` and `apps/desktop/src/lib/format.ts`.

### Base Surfaces & Borders

| Token | Hex | Usage |
|---|---|---|
| `--color-background` | `#080A0F` | Primary application canvas |
| `--color-surface` | `#0D1117` | Top bar, base panels, primary cards |
| `--color-surface-2` | `#11161F` | Secondary containers, table headers, nested panels |
| `--color-elevated` | `#161C26` | Modals, popovers, dropdowns, active hover states |
| `--color-border` | `#252D3A` | Default 1px structural borders and dividers |

### Brand & Interactive Accents

| Token | Hex | Usage |
|---|---|---|
| Primary Violet (`--color-primary`) | `#8B5CF6` | Primary CTAs, active navigation, focus rings, brand accents |
| Secondary Cyan (`--color-secondary`) | `#22D3EE` | Active scan telemetry, live progress, AI/terminal highlights |

### Semantic & Severity Palette

| Token | Hex | Usage |
|---|---|---|
| Critical | `#F43F5E` | Critical findings, destructive actions, error states |
| High | `#F97316` | High-severity findings, elevated warnings |
| Medium | `#EAB308` | Medium-severity findings, caution badges |
| Low | `#38BDF8` | Low-severity findings, informational security notices |
| Success | `#22C55E` | Passing checks, clean scans, compliant posture |

**Non-color-only rule:** Every severity badge, status indicator, and chart bucket must pair color with explicit text labels and/or distinct icons (`lucide-react`).

---

## 3. Typography

Fonts are loaded locally via `next/font/google` in `apps/desktop/src/app/layout.tsx` and mapped to Tailwind utility classes:

| Role | Font Family | CSS / Tailwind Class | Usage |
|---|---|---|---|
| UI Text | `Inter` | `font-sans` (`var(--font-inter)`) | Headings, navigation, descriptions, labels, tables |
| Technical / Code | `JetBrains Mono` | `font-mono` (`var(--font-jetbrains)`) | Code snippets, file paths, rule IDs, scores, timestamps, terminal |

**Rule:** Use `font-sans` and `font-mono` utility classes rather than hardcoded `font-[Inter]` or `font-[JetBrains_Mono]` bracket arbitrary values.

### Type Scale

- **Display / Page Title:** `24px–32px` (`font-semibold` / `font-bold`, tight tracking)
- **Section Title:** `18px–20px` (`font-semibold`)
- **Body:** `13px–14px`
- **Technical Metadata / Badges:** `10px–12px` (`font-mono`, uppercase tracking for micro-labels)
- **Code Blocks:** `12px–13px` (`font-mono`, tabular line numbers, highlighted vulnerable lines)

---

## 4. Icon System (Offline-First)

- **Standard:** `lucide-react` (bundled offline inside `@codesentinel/desktop`).
- **Prohibited:** External icon CDNs (e.g., Google Fonts `Material Symbols Outlined` `<link>` in `layout.tsx`). Because CodeSentinel is local-first and must work offline (`PROJECT.md` §5), all UI icons must render from the local bundle without external network requests.

---

## 5. Shared UI Primitives & Architecture

Before creating any new component, check `apps/desktop/src/components/ui/` and `apps/desktop/src/components/`:

- **Primitives (`@/components/ui/*`):** `badge.tsx`, `button.tsx`, `card.tsx`, `dialog.tsx`, `input.tsx`, `label.tsx`, `progress.tsx`, `select.tsx`, `separator.tsx`, `skeleton.tsx`, `table.tsx` (built on `@radix-ui/*` + `class-variance-authority` + `clsx` + `tailwind-merge`).
- **Feature Components:** `app-shell.tsx`, `new-project-dialog.tsx`, `new-scan-dialog.tsx`, `project-detail.tsx`, `theme-toggle.tsx`, `scan/live-vulnerability-ide.tsx`, `scan/differential-comparison-view.tsx`, `terminal/embedded-terminal.tsx`, `terminal/terminal-drawer.tsx`.
- **Shared Contract & Formatters:**
  - `packages/shared/typescript/src/index.ts` (`@codesentinel/shared`): canonical `Severity`, `Confidence`, `FindingCategory`, `ScanStatus`, `SEVERITY_ORDER`, `SEVERITY_STYLES`, `SEVERITY_COLORS`, `CATEGORY_LABELS`.
  - `apps/desktop/src/lib/format.ts`: `SCAN_STATUS_LABELS`, `SCAN_STATUS_STYLES`, `SEVERITY_LABELS`, `SEVERITY_DOT_CLASSES`, `SEVERITY_TEXT_CLASSES`, `SEVERITY_BAR_CLASSES`, `formatLine`, `formatRiskScore`, `formatDate`.

**Rule:** Never duplicate severity badge styles, date formatters, or table/card/dialog markup across route pages — import from `@/components/ui/*`, `@/lib/format`, and `@codesentinel/shared`.

---

## 6. Layout, Navigation & HCI Rules

- **Application Shell (`AppShell`):** Fixed `280px` left sidebar + `64px` top header bar + scrollable main content area (`max-w-[1440px]`), paired with the global slide-up `TerminalDrawer` (`@xterm/xterm`).
- **Responsive Windows:** Desktop (`>=1024px`) is primary (`tauri.conf.json` `minWidth: 1024`, `minHeight: 700`), but smaller viewports (`<768px`) must remain navigable (mobile menu drawer/toggle rather than hiding navigation completely) without horizontal overflow.
- **Loading, Empty & Error States:**
  - Loading: `Skeleton` components matching the target layout.
  - Empty: centered icon + clear explanation + primary CTA (never blank screens).
  - Error: explicit message and recovery path (via `sonner` toasts or inline error banners — never bare "Something went wrong").
- **Accessibility:**
  - Semantic HTML landmarks (`<nav>`, `<header>`, `<main>`), proper `<label>` associations, and `aria-label` on icon-only buttons.
  - Visible keyboard focus rings (`focus-visible:ring-2 focus-visible:ring-primary`).
  - Respect `prefers-reduced-motion: reduce` for scanline, pulse, and progress animations.

---

## 7. Known Design Drift (Tracked in `PLAN.md` Phase 21)

As documented in `STATE.md`, the current implementation has legacy drift against this spec that Phase 21 resolves:

1. `apps/desktop/src/app/layout.tsx` still loads Google Fonts `Material Symbols Outlined` from `fonts.googleapis.com`, and pages/components still render `<span className="material-symbols-outlined">` instead of `lucide-react`.
2. `apps/desktop/src/app/globals.css` still defines older MD3 surface/accent hexes (`#050710`, `#080C14`, `#5de6ff`, `#ffb4ab`) instead of `#080A0F`, `#0D1117`, `#11161F`, `#161C26`, `#252D3A`, `#22D3EE`, and the full severity palette.
3. `packages/shared/typescript/src/index.ts` (`SEVERITY_STYLES`, `SEVERITY_COLORS`) and `apps/desktop/src/lib/format.ts` (`SEVERITY_DOT_CLASSES`, `SEVERITY_TEXT_CLASSES`, `SEVERITY_BAR_CLASSES`) use mismatched Tailwind/hex colors (e.g., mapping `medium` to `secondary` cyan and `low` to `outline` slate instead of `#EAB308` / `#38BDF8`).
4. `apps/desktop/src/components/app-shell.tsx` hides the sidebar and topbar at `<md` (`hidden md:flex`) without a mobile navigation fallback, and includes dead/unwired header buttons (`keyboard_command_key`, `notifications`, `account_circle`).
5. Several pages duplicate inline `<button>`/`<table>`/`<select>` markup and use `font-[Inter]` / `font-[JetBrains_Mono]` instead of `@/components/ui/*` and `font-sans` / `font-mono`.
