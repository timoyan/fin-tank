<!--
Sync Impact Report:
- Version change: 2.0.0 → 2.1.0
- Modified principles: VI Design System & Visual Truth (expand from single fixed warm-paper theme to 3 curated token presets — Water Drop default, Deep Reservoir, and Warm Paper — emitted from single source of truth apps/web/theme/ft-token-values.ts via Panda CSS [data-theme] custom properties)
- Added principles: n/a
- Added sections: n/a
- Removed sections: n/a
- Templates: unchanged
- Living docs: docs/ui-kit.md (updated in 170-theme-presets), apps/web/DESIGN.md (updated in 170-theme-presets)
- Agent rules: .cursor/rules/ui-reuse.mdc (single-token-source rules unchanged)
- Changelog: CHANGELOG.md (Unreleased — recorded in 170-theme-presets)
-->

# fin-tank Constitution

## Core Principles

### I. Documentation & Change Discipline
Every change that lands on `main` MUST update root [`CHANGELOG.md`](../../CHANGELOG.md) in the same commit (or an immediate follow-up before push). Prefer Conventional sections (`Added` / `Changed` / `Fixed` / `Docs` / `Chore` / …) with a short SHA GitHub link. Chinese UTF-8 markdown MUST be edited with editor tools — never rewrite via PowerShell `Set-Content` without explicit UTF-8 encoding. Details: [`.cursor/rules/changelog.mdc`](../../.cursor/rules/changelog.mdc), [`.cursor/rules/shell-encoding.mdc`](../../.cursor/rules/shell-encoding.mdc), [`.agents/AGENTS.md`](../../.agents/AGENTS.md).

### II. Architecture Boundaries (NON-NEGOTIABLE)
Frontend lives in `apps/web` and follows Feature-Sliced Design: `app` → `pages` → `widgets` → `features` (verbs) → `entities` (nouns) → `shared`. Same-layer slices MUST NOT import each other. Prefer path aliases `@/` → `apps/web/src/` (package-local `src/`) and `#fn/` → `apps/web/functions/lib/`. Do **not** introduce new `@/core/*` or deep `../` cross-directory imports. There is exactly **one** Zustand finance store under `apps/web/src/shared/model/finance`. Long-form guidance: [`docs/fsd.md`](../../docs/fsd.md), [`docs/store.md`](../../docs/store.md). Ancillary Workers: presence Durable Object (`apps/presence`), transactional mail (`apps/mail`).

### III. Domain Invariants
Tank types / tanks / personal portfolio / shared portfolio books / personal loans / categories have fixed product boundaries — do not invent an「投資水箱」. Shared ledgers (L2) stay separate from the personal ledger; **L3 settlement into personal tanks is out of scope**. Shared portfolio books do **not** debit personal tanks. Terms: [`docs/glossary.md`](../../docs/glossary.md). Enforce day-to-day rules from [`.agents/AGENTS.md`](../../.agents/AGENTS.md); product overview in [`docs/requirements.md`](../../docs/requirements.md).

### IV. Testing & Quality
Changing pure logic requires tests. Do not treat whole-repo coverage % as a KPI. Workers / E2E / RTL conventions live in [`docs/testing.md`](../../docs/testing.md). Mobile / narrow UI MUST follow [`docs/mobile-ui.md`](../../docs/mobile-ui.md). SPA visual changes MUST also satisfy **VI** and [`docs/ui-kit.md`](../../docs/ui-kit.md).

### V. Platform Truth
Cloudflare Pages Functions + D1 with Last-Write-Wins sync are the remote source of truth. LocalStorage is an offline cache. Shared ledger／portfolio WebSocket signals dirty only (no entity rows). When push is healthy, clients MUST prefer direct read-cache invalidate／refetch (`ledgers`／`portfolio` domains); sync pull remains for heal、disconnect poll、and focus fallback. Prefer existing sync scopes (`personal` / `ledgers` / `all`) over inventing parallel sync channels without a Spec Kit feature.

### VI. Design System & Visual Truth (NON-NEGOTIABLE)
Visual source of truth is **`apps/web/theme/ft-token-values.ts`** (raw values) → Panda codegen (`apps/web/panda.config.ts` / `apps/web/styled-system/styles.css`) which emits **`--ft-*`** aliases plus recipes / legacy BEM classes. Visual spec: [`apps/web/DESIGN.md`](../../apps/web/DESIGN.md); index: [`docs/ui-kit.md`](../../docs/ui-kit.md); narrow UI: [`docs/mobile-ui.md`](../../docs/mobile-ui.md); agent rule: [`.cursor/rules/ui-reuse.mdc`](../../.cursor/rules/ui-reuse.mdc).

- New UI MUST reuse tokens / recipes / shared primitives (`@/shared/ui/panda`, `@/shared/ui/*`). MUST NOT hard-code hex / rgba in feature code or copy near-duplicate `*Styles.ts` button / input skins.
- Product themes for `apps/web` SPA are a closed set of three curated light presets defined solely in `apps/web/theme/ft-token-values.ts` and switched via `[data-theme="..."]` CSS custom properties (no React ThemeProvider context bloat, no parallel CSS stack; `apps/mobile` keeps its own native palette): **`water-drop`** (default: crisp misty-blue canvas, clean white surfaces, deep ocean rail, cerulean water-blue accent), **`deep-reservoir`** (calm cool slate-blue canvas, cool-ivory surfaces, deep slate-teal rail, muted ocean-teal accent), and **`warm-paper`** (classic "The Daily Desk" warm stone canvas, warm paper surfaces, dark espresso rail). All three presets keep solid resting surfaces with hairline borders (no nocturnal translucent dark glass, no backdrop blur, no neon glow) and clear separation between primary accent and green/red income/expense semantics. MUST NOT invent pink / purple / neon / glow as primary chrome.
- MUST NOT introduce a parallel design stack (Tailwind utilities as the main path, a second select / button skin, or ad-hoc per-component color overrides) unless a Spec Kit change amends this principle.
- **Tailwind is not a dependency.** `panda.config.ts` uses `presets: []` (no utility layer). Class names like `hidden md:flex` in TSX are **not** Tailwind JIT: they are a closed, hand-written set in `apps/web/src/index.css` (`.hidden`, `.md:flex`, `.md:block`, `.md:hidden` at 768px). MUST NOT add Tailwind-like utilities (`flex`, `flex-col`, `grid`, `md:grid`, `md:grid-cols-2`, `order-*`, arbitrary `md:grid-rows-[…]`, …) as if a scanner will emit CSS. New layout MUST use a named class in `index.css`, inline `display` / `gridTemplate*`, or Panda `css()` / recipes.
- Panda CSS **is** the design-system codegen path: change token values only in `theme/ft-token-values.ts`; prefer `css` / recipes from `@/shared/ui/panda`. Legacy BEM classes (`.ft-btn`, `.ark-input`, …) remain supported via the same style objects.
- When inline styles are unavoidable, use `var(--ft-*)` or `@/shared/ui/tokens` (`ft.*`) — never raw color literals.

### VII. Autonomy & Review Discipline (NON-NEGOTIABLE)
- **日常開發自主推進**：常規編程、測試、型別修復、重構與檔案讀寫一律自動進行，不發起瑣碎詢問。
- **Spec Kit 串接**：新功能走 `specify → clarify → plan → tasks → analyze → implement`，然後停。`project-coordinator` 主導 `specify → analyze`、`/speckit-converge`、文件對齊與 git/PR/deploy。**clarify 之後**若仍有待答問題、`[NEEDS CLARIFICATION]`、checklist 未過或 Outstanding 高影響項，必須停下來等使用者確認再進 plan；若無關鍵歧義則立刻 plan。**analyze 之後**若有 CRITICAL／HIGH／MEDIUM 發現，必須停下來等確認再 implement；零發現或僅 LOW 則立刻 implement。**implement 與 review**：若協調者在 Herdr 裡且對應角色活著，優先以 `herdr agent prompt <name> "<task>" --wait` 分流（`project-implementer` 執行 `implement` 與 `Blocking`／使用者核可之 `Suggestion`・`Nit` 修改、`project-checker` 負責跑驗證工具鏈且主 pane 不重複跑測試、`project-reviewer` 審查 diff；依 Scope 對到改動檔，不要自動開 pane）。沒有活著的 pane 才在本地套用同一份 role 檔。`implement` 與 `review-code` 完成後必須停下，待 `Blocking` 修完再由使用者跑 `/speckit-converge`，讓 ADR 與 living spec 對齊最終程式碼。不要另加「plan 看起來可以嗎」之類的固定閘門。細節：[`.cursor/rules/speckit-pipeline.mdc`](../../.cursor/rules/speckit-pipeline.mdc)。
- **Spec Kit 關鍵審查**：破壞性變更（Breaking Changes）、核心架構邊界轉移、或資料模型（Schema）變更等重大決策仍須發起 Review；一般技術實作細節一律採用推薦最佳實踐自主完成。
- **危險指令防護**：破壞性命令（如 `git reset --hard`、`git push --force`、未明確指定的檔案大量刪除）嚴格禁止未經指示自行執行。

## Documentation Layout

| Layer | Location | Role |
|-------|----------|------|
| Governance (this file) | `.specify/memory/constitution.md` | Short non-negotiables; Constitution Check for every plan |
| Agent enforcement | `.agents/AGENTS.md`, `.cursor/rules/` | Everyday coding rules |
| Living norms / product map | `docs/` (`glossary`, `fsd`, `store`, `testing`, `ui-kit`, `mobile-ui`, `requirements`, `roadmap`, `task`) | Long-form reference |
| New features | `specs/<feature>/` via Spec Kit skills | **Only** place for new feature specs / plans / tasks |
| Architecture decisions | `docs/adr/` | Extracted ADRs after feature convergence |

**New features MUST use Spec Kit** (`specify → clarify → plan → tasks → analyze → implement`, then `review-code` before `converge`, with conditional pauses after clarify and analyze; `/speckit-checklist` is optional and not part of the default chain). Do **not** add new files under `docs/plans/`.


## Development Workflow

1. Establish or amend this constitution before large process changes.
2. For product/tech work: Spec Kit skills only — no parallel ad-hoc plan docs in `docs/plans/`.
3. Keep living `docs/` and AGENTS in sync when behavior or terminology changes.
4. Stop leftover local servers after E2E (see [`.cursor/rules/e2e-cleanup.mdc`](../../.cursor/rules/e2e-cleanup.mdc)).

## Governance

This constitution supersedes conflicting ad-hoc instructions for Spec Kit workflows. Amendments require updating this file, noting the change in `CHANGELOG.md`, and aligning AGENTS / living docs links if paths or rules shift. PRs and agent runs MUST pass a Constitution Check when producing `plan.md`. Complexity that violates a principle needs explicit justification in the plan's Complexity Tracking section.

**Version**: 2.1.0 | **Ratified**: 2026-08-08 | **Last Amended**: 2026-12-30
