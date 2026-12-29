# Contributing to fin-tank

Thank you for your interest in `fin-tank`! Please read through the local development workflow and repository conventions below before opening an Issue or Pull Request.

If you are new to the codebase, start with [docs/onboarding.md](docs/onboarding.md) (~60-minute walkthrough of core concepts, data flow, and directory layout).

> 🇹🇼 繁體中文精簡摘要請見文末「[繁體中文摘要](#繁體中文摘要)」。

---

## 🧰 Prerequisites

- **Node.js** (latest LTS recommended) and **Yarn v4** (if not installed globally, prefix commands with `npx yarn`)
- **uv** (on Windows, always run Python scripts via `uv run python ...` rather than the system `python` stub)

---

## 🚀 Local Quick Start

1. **Install dependencies**:

   ```bash
   npx yarn install
   ```

2. **Initialize local D1 database and demo data**:

   ```bash
   npx yarn db:local:smoke:reset
   ```

   Demo account: `test@example.com` / `password123`.

3. **Copy local environment variables**:

   Copy [`apps/web/.dev.vars.example`](apps/web/.dev.vars.example) to `apps/web/.dev.vars` (gitignored).

4. **Start the dev servers** (start `dev:presence` first):

   ```bash
   # Terminal 1: UserPresence Durable Object worker (port 8790)
   npx yarn dev:presence

   # Terminal 2: Pages Functions + Vite proxy (port 8788)
   npx yarn dev
   ```

   Open **`http://127.0.0.1:8788`** (do not use Vite's `:5173` directly, as it does not serve `/api/*`).

---

## 🏗️ Architecture & UI Conventions

- **Frontend layout (6-layer FSD)**: Follow the unidirectional dependency rule `app → pages → widgets → features → entities → shared`. Same-layer slices must not import each other; see [docs/fsd.md](docs/fsd.md).
- **Import path aliases**: Use `@/` (`apps/web/src/`) on the frontend and `#fn/` (`apps/web/functions/lib/`) in Pages Functions; avoid deep relative imports (`../../`).
- **Design tokens & UI reuse**: Always reuse `--ft-*` tokens, Panda CSS recipes, and shared components (see [docs/ui-kit.md](docs/ui-kit.md)). Raw hex / `rgba` color literals are prohibited, and **Tailwind CSS is not used in this repo**.
- **State management**: Keep a single Zustand finance store (`apps/web/src/shared/model/finance/`); see [docs/store.md](docs/store.md).
- **New feature workflow (Spec Kit)**: Substantive features or architectural changes must go through Spec Kit ([`.specify/memory/constitution.md`](.specify/memory/constitution.md), `specs/`).

---

## 🧪 Quality Checks & Pull Request Guidelines

Before submitting a PR, verify that all quality gates pass (running `npx yarn test:harness --related=origin/main` executes all checks and related tests in one command; individual commands are listed below):

```bash
# Run the full PR gate (Biome + colors + FSD boundaries + i18n + typecheck + related tests)
npx yarn test:harness --related=origin/main

# Or run individual checks:
npx biome check --error-on-warnings .     # Formatting & lint
npx yarn check:colors --strict            # Design token enforcement (no raw hex/rgba)
npx yarn fallow:boundaries                # FSD layer boundary verification
npx yarn check:i18n                       # Bilingual catalog key & placeholder parity
npx yarn typecheck                        # TypeScript typecheck
```

### PR Checklist

1. **Update the changelog**: Every change landing on `main` must add a one-line summary under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md).
2. **Keep docs in sync**: If you change terminology, UI labels, environment variables, or architecture, update the affected `.md` files in the same PR.
3. **Stay focused**: Keep each PR scoped to a single concern without unrelated refactors or stray files.
4. **Never commit secrets or private config**: Do not commit `.dev.vars`, `wrangler.local.toml`, real private domains, or any API keys/secrets.

For security issues, see [SECURITY.md](SECURITY.md) — **never disclose vulnerability details in a public Issue**.

---

## 繁體中文摘要

- **環境需求**：Node.js（建議最新 LTS）、Yarn v4（統一使用 `npx yarn`）；Windows 執行 Python 請透過 `uv run python ...`。
- **本機啟動**：依序執行 `npx yarn install` → `npx yarn db:local:smoke:reset`（示範帳號 `test@example.com` / `password123`）→ 複製 `apps/web/.dev.vars.example` 為 `apps/web/.dev.vars` → 先開 `npx yarn dev:presence`（8790）再開 `npx yarn dev`（8788），開啟 `http://127.0.0.1:8788`。
- **架構與 UI 規範**：前端採 FSD 六層單向依賴（[docs/fsd.md](docs/fsd.md)）、路徑別名 `@/` 與 `#fn/`、統一複用 `--ft-*` tokens 與 Panda recipes（禁止裸色 hex/rgba、不使用 Tailwind，見 [docs/ui-kit.md](docs/ui-kit.md)）、維持單一 Zustand store（[docs/store.md](docs/store.md)）；實質新功能須走 Spec Kit（[`.specify/memory/constitution.md`](.specify/memory/constitution.md)）。
- **PR 門檻**：提交前須通過 `npx yarn test:harness --related=origin/main`（含 Biome、色碼、FSD 邊界、i18n、型別與相關測試），並更新 [CHANGELOG.md](CHANGELOG.md)（`## [Unreleased]`）與對應文件、勿提交機密設定。安全漏洞請走 [SECURITY.md](SECURITY.md) 私下通報，勿開公開 Issue。
