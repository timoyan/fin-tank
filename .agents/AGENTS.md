# Agent Rules for fin-tank

## Multi-pane role collaboration (Orca / Herdr — all agents)

**CRITICAL RULE**: In this repo, **Cursor, Agy (Antigravity), Claude Code**, and any other integrated agent must follow the same multi-pane delegation policy. Canonical text: [`.agents/rules/herdr-role-collaboration.md`](rules/herdr-role-collaboration.md). Cursor `alwaysApply` mirror: [`.cursor/rules/herdr-role-collaboration.mdc`](../.cursor/rules/herdr-role-collaboration.mdc).

1. Do **not** rely solely on `HERDR_ENV=1` / `HERDR_SESSION`. Before coding, check **Orca first**: `orca terminal list --worktree active --json` + `orca agent list --json` (dispatch via `orca orchestration send --to <term_handle> --type handoff …`, wait via `orca terminal wait --for tui-idle`, read via `orca agent read`; never use `orca terminal send` to message another agent). If Orca has no live role panels, check **Herdr second**: `herdr session list` + `herdr --session <session> agent list` against any `running` session (`$env:HERDR_SESSION`, `speckit-fin-tank`, or `default`) and dispatch via `herdr --session <session> agent prompt … --wait`. Delegate `implement` and post-review code edits to **project-implementer**, verification to **project-checker**, diff review to **project-reviewer**. Do not bulk-edit source in the coordinator pane when implementer is live.
2. Order after implement: **checker → reviewer → [Blocking fixes via implementer] → checker again**. Do not auto-start panes without instruction or `/speckit-converge` before review is clean.
3. When neither Orca nor Herdr has live role panes: apply `agent-roles/*.md` locally and state **Orca dispatched / Herdr dispatched / local** in the reply.

## Spec Kit (new feature workflow)

**CRITICAL RULE**: New features / substantive product or technical changes must go through the **GitHub Spec Kit**. Do not add `docs/plans/*`.

1. Governance short-form: [`.specify/memory/constitution.md`](../.specify/memory/constitution.md) (run a Constitution Check for every plan).
2. Cursor skills: `.cursor/skills/speckit-*`. **Chained run** (new feature / `/speckit-specify` / 「走 speckit」):

   ```
   specify → clarify → plan → tasks → analyze → implement
   ```

   Conditional pauses (do **not** add extra review gates):
   - **After clarify**: if questions were asked, `[NEEDS CLARIFICATION]` remains, the spec checklist still fails, or Outstanding / high-impact Deferred items remain → **stop**, summarize, wait for the user to confirm before `/speckit-plan`. If no critical ambiguities and the checklist passes → **continue immediately** to plan.
   - **After analyze**: if any **CRITICAL** / **HIGH** / **MEDIUM** finding → **stop**, show findings, wait for confirm before `/speckit-implement`. If zero findings or **only LOW** → **continue immediately** to implement.
   - **Implement & Review**: `project-coordinator` owns `specify → clarify → plan → tasks → analyze`, `/speckit-converge`, docs sync, and git/PR/deploy. Before coding, check **Orca first** (`orca terminal list --worktree active --json` + `orca agent list --json`), then **Herdr second** (`herdr session list` + `herdr --session <session> agent list`, not `HERDR_ENV=1` alone); when role panes are live, delegate `implement` (and post-review `Blocking` / user-confirmed `Suggestion` & `Nit` edits) to `project-implementer` (`gemini-helium-medium` on Agy), toolchain verification to `project-checker` (`gemini-helium-low`) without re-running duplicate checks in coordinator, and diff audit to `project-reviewer` (`gemini-4-neon-medium`) matching `agent-roles/*-checker.md` and `*-reviewer.md` by Scope. Do not auto-start Herdr panes without instruction. Stop after `implement` + `review-code` before `/speckit-converge`; apply role files locally only if neither Orca nor Herdr has live panes. The user runs `/speckit-converge` after Blocking fixes.
   - A single slash command does not start the chain. Detail: [`.cursor/rules/speckit-pipeline.mdc`](../.cursor/rules/speckit-pipeline.mdc).
   - `/speckit-checklist` is optional extra requirements-quality review. It is **not** part of the default chain.
3. Feature artifacts: `specs/<feature>/`. Do not add parallel ad-hoc plan docs under `docs/plans/`.
4. Long-form specs still live in [`docs/`](../docs/) (see [`docs/README.md`](../docs/README.md); pattern quick-ref: [`docs/patterns.md`](../docs/patterns.md)); architecture decisions live in [`docs/adr/`](../docs/adr/).
5. Day-to-day enforcement rules are this file and [`.cursor/rules/`](../.cursor/rules/).
6. Commands use the `/speckit-*` form (hyphen). All skills live canonically under `.agents/skills`. Per-agent mounts (`.github/skills`, `.grok/skills`, `.cursor/skills`, `.claude/skills`, `.codex/skills`) are auto-linked discovery mounts. `yarn install` runs `yarn link-skills` (`node scripts/link-agent-skills.mjs`) from `prepare`. Do not edit mounted skill files directly — update canonical skills under `.agents/skills`.

## Changelog (`main` — mandatory)

**CRITICAL RULE**: Every commit landing on **`main`** must be recorded in the root [`CHANGELOG.md`](../CHANGELOG.md). **No exceptions** (including single-line changes, partial staged commits, and diff-tab targeted files).

1. During development, write under `## [Unreleased]`; when merged to `main`, move to `## YYYY-MM-DD` (Asia/Taipei).
2. New bullets have a type section, a one-line summary, and a **pull request link** once the PR exists: `` - summary（[#48](https://github.com/timoyan/fin-tank/pull/48)） ``. Do not add new commit-SHA links. Do not rewrite historical SHA links already on `main`. Direct commits on `main` have no PR number — leave them unlinked.
3. Canonical rule: [`.agents/rules/changelog.md`](rules/changelog.md). Cursor `alwaysApply` mirror: [`.cursor/rules/changelog.mdc`](../.cursor/rules/changelog.mdc).
4. "Docs-only / tiny" commits must still be recorded. If the user asks to commit only staged files, the CHANGELOG update must be in the same commit or the very next one — never push code without it.
5. When editing CHANGELOG or Chinese markdown, **never use PowerShell `Set-Content` to overwrite the whole file** (encoding corruption risk). Use the editor tool to change individual lines. See [`.agents/rules/shell-encoding.md`](rules/shell-encoding.md) (Cursor mirror: [`.cursor/rules/shell-encoding.mdc`](../.cursor/rules/shell-encoding.mdc)).
6. Do **not** put `[skip ci]` on a pull-request tip (GitHub skips the whole `pull_request` workflow). There is no changelog stamp bot. After `gh pr create`, append the PR link and push that commit without `[skip ci]`.

## Python (Windows: use uv)

**CRITICAL RULE**: Always run Python via **`uv`** (`uv run python …` / `uv python find`). Do **not** use `python` / `python3` from PATH (often a hollow WindowsApps Store stub). Rule: [`.cursor/rules/uv-python.mdc`](../.cursor/rules/uv-python.mdc).

## Commit gate (any commit)

**CRITICAL RULE**: **Any** `git commit` must pass format / design tokens / architecture boundaries / typecheck / **related** unit tests before proceeding (see [`.agents/rules/commit-checks.md`](rules/commit-checks.md); Cursor mirror: [`.cursor/rules/commit-checks.mdc`](../.cursor/rules/commit-checks.mdc)).

1. `npx biome check --error-on-warnings .` → `npx yarn check:colors --strict` → `npx yarn fallow:boundaries` → `npx yarn typecheck` → `npx yarn test:related-staged` (Vitest `related` for staged `.ts` / `.tsx`; skip if no TS staged). PR CI uses `test:harness --related`; `main` push keeps the full sharded harness.
2. Husky `pre-commit`: runs `lint-staged` then the five steps above; failure blocks the commit. `pre-push` does not repeat checks.
3. Full Vitest / harness runs are CI's responsibility. Agents must not bypass with `--no-verify` unless the user explicitly requires it.

## Strict Documentation Synchronization

**CRITICAL RULE**: Whenever you make ANY code modifications (adding features, changing terminology, fixing bugs):

1. **BEFORE** reporting completion to the user, you MUST use the `grep_search` tool to search across all `.md` files in the project for terms related to your changes.
2. Identify if any old descriptions, UI labels, or architectural notes in the documentation are now outdated.
3. Update those `.md` files immediately to reflect the new state of the project.
4. At the very end of your response to the user, you MUST output a checklist confirming this process:
   `[x] Used grep_search to check .md files for outdated terms`
   `[x] Updated relevant documentation (or confirm none needed updating)`

## Import Path Alias (`@/` / `#fn/`)

**CRITICAL RULE**: Prefer path aliases over deep relative imports such as `../../../`.

1. **`@/`** → `apps/web/src/` (frontend, package-local `src/`): `apps/web/tsconfig.app.json` `paths`, Vite / Vitest `resolve.alias`.
2. **`#fn/`** → `apps/web/functions/lib/` (Pages Functions): `apps/web/package.json` `imports`, `apps/web/tsconfig.workers.json` `paths`, Vitest alias (Pages bundler reads `imports` — do not rely on `wrangler.toml` `[alias]`).
3. When adding or editing files under `apps/web/src/`, prefer `@/pages/*`, `@/widgets/*`, `@/features/<verb-slice>`, `@/entities/<name>`, `@/shared/*`, `@/app/*`. Do not introduce `@/core/*`.
4. When adding or editing files under `apps/web/functions/api/`, write imports like `#fn/auth` or `#fn/ledgers`. Do not use deep `../../lib/...` paths.
5. Do **not** introduce new `../` or `../../` cross-directory imports in `apps/web/src/` or from `apps/web/functions/api/` into `apps/web/functions/lib/`.
6. Same-package npm imports (`react`, `zustand`, etc.) are unchanged; `functions/lib` internal same-directory imports may use `./`; CSS may use `@/index.css`.
7. If you change the import style project-wide, update `README.md` / `docs/task.md` so the convention stays documented.
8. SPA narrow-screen UI (control height, iOS zoom, settings list scroll, category and account layout): follow [`docs/mobile-ui.md`](../docs/mobile-ui.md).

## UI reuse / theme (read before writing any UI)

**CRITICAL RULE**: When writing or editing SPA UI, **always reuse existing components, Panda recipes, and `--ft-*` tokens**. Do not invent a second design system. Governance: constitution **VI**.

1. Index: [`docs/ui-kit.md`](../docs/ui-kit.md) (`AppSelect`, `@/shared/ui/panda` recipes, `.ft-btn`, `.ark-input`, `theme/ft-token-values.ts`, `ft` / `panelControlStyles`, etc.).
2. Cursor rule: [`.cursor/rules/ui-reuse.mdc`](../.cursor/rules/ui-reuse.mdc) (applies to `apps/web/src/**/*.{tsx,ts,css}`).
3. Narrow-screen detail: [`docs/mobile-ui.md`](../docs/mobile-ui.md); pattern supplement: [`docs/patterns.md`](../docs/patterns.md) §5.
4. Cross-feature shared components go in `src/shared/ui/` and must be documented in `docs/ui-kit.md`.
5. Settings list row action semantics: subtle "edit" + "⋯" overflow menu (aligned with account / category pages). Do not stack primary text buttons on every row.
6. **Prohibited** inside a feature: bare hex / rgba, pink / purple primary colors, duplicated `btnGhost` / `inputStyle` skins. Token literal values are changed only in `theme/ft-token-values.ts`; necessary inline values use `@/shared/ui/tokens`.
7. **Tailwind is not in the stack.** `hidden md:flex` is four hand-written classes in `apps/web/src/index.css`, not Tailwind JIT. Do not invent `flex-col` / `md:grid` / `order-*`. New layout: named `index.css` class, inline grid, or Panda `css()`. Constitution **VI**.
8. After changing a token or recipe, run `yarn panda` (codegen + cssgen).

## State module layout (`src/shared/model/finance/`)

Full design doc: [`docs/store.md`](../docs/store.md). Prefer `@/shared/model/finance/store` or `@/entities/<domain>`.

- **`store.ts`**: public barrel — import `useFinanceStore` / projections / compat `store` from here.
- **`financeStore.ts`**: Zustand `create` + `persist` wiring only.
- **`financeActions.ts`**: all mutating actions (`createFinanceActions`).
- **`persistMerge.ts`**: `INITIAL_STATE`, localStorage `merge` (backfill fields, v0→v1 category migration, tank type normalization).
- **`projections.ts`**: pure `toTWD` / `getTanksWithBalances` / `getMonthProjection`.
- **`storeCompat.ts`**: non-React / test façade.
- **`portfolio.ts`**: holdings views, totals, kind filter (not a second store).
- **`tankTypes.ts`**: `TankTypeDefinition` defaults / merge / behavior helpers (`classification`, `can_payoff`, `can_use_for_investment`); legacy `asset` / `liability` → `cash` / `credit_card`.
- **`scheduleNormalize.ts`** / **`scheduleEngine.ts`**: schedule normalization and idempotent back-fill (`schedtx-{ruleId}-{date}`).

Prefer extending these files over re-bloating a single god-module. Do **not** split into multiple Zustand stores.

## Frontend directory layout (FSD)

**CRITICAL RULE**: Follow Feature-Sliced Design: `app` → `pages` → `widgets` → `features` (verbs) → `entities` (nouns) → `shared`. Same-layer slices **must not** import each other; composition moves up to widgets / pages. The single Zustand finance store remains in `shared/model/finance`.

> **Full guide**: [`docs/fsd.md`](../docs/fsd.md) (directory tree, six layers, Fallow, decision flow). Prefer `@/pages/*`, `@/widgets/*`, `@/features/<verb-slice>`, `@/entities/*`, `@/shared/*`, `@/app/*`. Enforce: `yarn fallow:boundaries`. Do **not** add `@/core/*` or legacy feature paths.

1. **`src/features/*` (verbs)**: `add-transaction`, `command-palette`, `manage-exchange-rates`, `manage-tank-types`, `manage-schedules`, `manage-registration-invites`, `manage-ledgers`, `manage-portfolio-books`, `portfolio-actions`, `manage-loans`, `month-report`, `import-bank-statement`, `export-csv`. Externally import only each slice's `index.ts`.
2. **`src/widgets/`**: composition shells — `app-header`, `authenticated-shell`, `mobile-shell`, `personal-workspace`, `share-workspace`, `settings-drawer`, `month-report`, `transaction-list`.
3. **`src/pages/`**: route pages — `login`, `dashboard`, `personal`, `share`.
4. **`src/entities/`**: noun public APIs (e.g. `tank`'s `TankSummary` display components).
5. **Gateway**: `src/app/App.tsx` selects mobile / desktop shell + react-router. Do not create a parallel `features/desktop|mobile` tree.
6. Details: [`docs/requirements.md`](../docs/requirements.md) §2.

## Tank vs Category vs Portfolio

Full reference and prohibited terms: [`docs/glossary.md`](../docs/glossary.md). Short rules:

- **Tank types** are syncable entities (`tankTypes` / D1 `tank_types`), not a fixed enum. Defaults: `cash` (asset, invest OK, no payoff) and `credit_card` (liability, payoff OK, no invest). `Tank.type` stores the type id.
- **Tanks** (product name: 水箱; storage name: `FundingLocation`) = balances whose behavior comes from the type definition. Legacy `asset` / `liability` normalize on hydrate.
- **Personal investment holdings** (`portfolio-actions` / `instruments` + `positions`) = personal page column 2 (below loans) and mobile "Investment" segment. Instruments may have `asset_class` (stock / ETF / fund). Buy/sell deducts from investable tanks. Net worth = tanks + personal holdings market value (excluding shared books / loans).
- **Shared portfolio books** (`manage-portfolio-books` / `portfolio_*`) = collaboratively edited instruments and positions (also with `asset_class`). Do **not** deduct from personal tanks. Coexists with personal holdings — no two-way mirroring.
- **Personal loans** (`manage-loans` / `loans` + `loan_rate_periods`) = non-tank liabilities. Tiered interest rates, grace period, principal + interest dual-category debit (from `debit_from_date`, no retroactive pre-interest-date entries), early payoff. Net worth overview does not subtract loan `balance`.
- **Categories** (product name: 科目) = budget / P&L rows (fees, dividends, realized gains/losses).
- Shared ledger code prefix is `Ledger*`; personal ledger is `Transaction`. Do not use a "Ledger-First" slogan.
- Do **not** invent an "investment tank". Use the personal portfolio panel or shared portfolio books.
- Tank / tank-type CRUD: create / update / delete. Deleting a type fails while any non-deleted tank still references it.

## Component State Management (Anti-God Component)

**CRITICAL RULE**: Avoid having a single component hold too many `useState` calls, which causes poor performance, unclear responsibility, and difficulty writing unit tests.

1. **State count limit**: a single component should not have more than 10 local `useState` calls. If it does, the component likely needs splitting or state aggregation.
2. **Aggregate form state**: for large forms, group highly related field states into a single object state or manage them with `useReducer`.
3. **Responsibility separation and delegation**: extract forms with heavy validation and computation into pure presentational / controlled child components (e.g. `<XxxForm />`). The parent component (e.g. `XxxPanel` or `XxxWorkspace`) handles data fetching, list display, and API calls. Transient child state (e.g. in-progress input text, current form step) must not be lifted to the parent — pass results back via callbacks like `onSuccess` or `onSubmit`.
4. **Testability**: extracted form components must be unit-testable without depending on external context (routing or global store fetch logic) in order to validate boundary conditions and required field checks.

## Agent Autonomy & Clarification Discipline

**CRITICAL RULE**: Minimize unnecessary micro-confirmations. Only request review at critical decision points.

1. **Autonomous day-to-day implementation**: file reads/writes, unit tests, type checks, and code refactors must be completed autonomously. Do not interrupt the user for minor details (naming preferences, style tweaks).
2. **Spec Kit question limit**: when running `/speckit-clarify` or planning, only ask review questions about major architecture boundaries, breaking changes, or schema field changes (maximum 1–2 questions). All minor details default to the recommended value.
3. **Destructive command protection**: strictly prohibited from autonomously executing destructive or high-risk commands (`git reset --hard`, `git push --force`, bulk unconfirmed file deletion, production deployment, database reset) without explicit user instruction. The `PreToolUse` safety gate is provided by `.agents/hooks.json` and `.agents/scripts/safety-check.cjs` (safe commands auto-allowed; high-risk commands force `force_ask` or `deny`).
