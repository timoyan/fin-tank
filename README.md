# 💧 Fin Tank — Personal Finance Water-Tank, Multi-Currency Ledger & AI Assistant

**English** | [繁體中文](README.zh-TW.md)

**Fin Tank** is a self-hosted personal and shared finance workspace built on **Cloudflare Pages + D1**. It models your money around **Water Tanks (Funding Locations)** instead of flat spreadsheets—combining multi-currency transactions, monthly category projections, personal investment portfolios, loans, scheduled auto-backfill, retirement planning, shared ledgers & portfolio books, an in-app Workers AI financial assistant, and an OAuth 2.1 + MCP server for external AI agents.

> 🤖 **Deploy to Cloudflare with an AI coding agent**: Hand **[docs/cloudflare-setup.md](docs/cloudflare-setup.md)** directly to Claude Code, Cursor, Codex, or Antigravity:
> ```text
> Read docs/cloudflare-setup.md and help me provision and deploy Fin Tank to my Cloudflare account.
> ```

Documentation index: [docs/README.md](docs/README.md) · Onboarding: [docs/onboarding.md](docs/onboarding.md) · Changelog: [CHANGELOG.md](CHANGELOG.md) · Contributing: [CONTRIBUTING.md](CONTRIBUTING.md) · Security: [SECURITY.md](SECURITY.md)

---

## 📸 Screenshots

| Desktop Dashboard (`/dashboard`) | Personal Tanks, Portfolio & Transactions (`/personal`) |
| --- | --- |
| ![Desktop Dashboard](docs/assets/demo-dashboard.png) | ![Personal Workspace](docs/assets/demo-personal.png) |

<details>
<summary>📱 Mobile Responsive PWA (<code>&lt; 768px</code>)</summary>

<img src="docs/assets/demo-mobile.png" alt="Mobile PWA Dashboard" width="320" />

</details>

---

## ✨ Key Features

1. **💧 Water Tanks & Transaction Ledger**: Multi-currency cash, bank, and credit-card tanks with customizable tank types (`tank_types`), chronological transaction ledger, grouped category filtering, monthly category projections, and net-worth history snapshots.
2. **🕒 Scheduled Auto-Backfill**: Recurring income/expense, transfer, and investment rules (daily/weekly/monthly/yearly/custom interval) with timezone-aware deterministic IDs that backfill missed occurrences without duplicates.
3. **📈 Personal Investments & Loans**: Buy/sell holdings linked to investable tanks, dividends, fees, realized P&L, full buy-edit/cancel replay, and one-click market price sync (TW stocks, US stocks/ETFs via Finnhub, official fund NAVs). Personal loans support tiered interest rates, grace periods, and early payoff.
4. **📒 Shared Ledgers & Shared Portfolio Books**: Independent collaborative ledgers (multi-currency, per-ledger categories, private R2 receipt images, owner close/reopen) with real-time WebSocket invalidation via `UserPresence` Durable Object; shared portfolio books track collaborative capital and P&L without touching personal tanks.
5. **🌅 Retirement Planning**: `/retirement` workspace for retirement cashflow projections, withdrawal targets, and dual savings-rate tracking.
6. **💬 In-App AI Financial Assistant**: Powered by Cloudflare **Workers AI** (`AI` binding) for conversational queries, multimodal receipt image analysis, and human-confirmed transaction draft cards. Lazy-loaded so it adds zero cost to initial page load.
7. **🔐 Modern Auth & Security**: Email + password (`scrypt`), **Passkey (WebAuthn)**, **Google OIDC** (optional), 10-minute **Step-Up** verification for sensitive actions, device session management, and security audit logs.
8. **🤖 External AI Agent Integration (OAuth 2.1 + MCP)**: Built-in OAuth 2.1 (PKCE) + MCP Server with granular scopes, tank/ledger resource scoping, consent UI, grant revocation, and audit history.
9. **📱 Desktop & Mobile PWA & Multi-Theme Presets**: Collapsible desktop left rail (`/dashboard`, `/personal`, `/share`, `/schedule`, `/retirement`, `/settings`), `Cmd/Ctrl + K` command palette, UTF-8 BOM CSV export, bottom-nav mobile PWA (`< 768px`) with App Shortcuts, and three WCAG AA appearance presets (**Water Drop** default, **Deep Reservoir**, and **Warm Paper**) with zero-FOUC pre-paint loading and cross-device account sync.
10. **🌐 Multi-language (`en` / `zh-TW` / `ja` / `ko`)**: Two-level lazy-loaded `i18next` catalogs (16 namespaces × 4 locales split into 64 on-demand hashed chunks), live language switching on login/sidebar/settings, `Accept-Language`-aware AI Chat system prompt and transactional emails, and backward-compatible API error-code mapping.

---

## 🛠️ Tech Stack

- **Frontend**: React 19 + TypeScript 7 + Vite 8 (Yarn v4 workspaces: `@/` → `apps/web/src/`, `#fn/` → `apps/web/functions/lib/`), Panda CSS, Ark UI, TanStack Query, Zustand (single offline-first write buffer + LWW overlay), `nuqs`, `currency.js`, `react-router-dom` v7, `vite-plugin-pwa`, Feature-Sliced Design (FSD) enforced by Fallow.
- **Backend & Infrastructure**: Cloudflare Pages Functions + D1 (SQLite) + R2 (private receipts) + Durable Objects (`UserPresence`) + Workers AI (`AI`) + Email Service (`apps/mail`) + Cron Trigger (`apps/cron`).
- **Quality & Testing**: Biome, Fallow boundaries, Husky + lint-staged, Vitest (unit + Workers API integration via `getPlatformProxy`), Playwright E2E, and GitHub Actions CI ([`.github/workflows/ci-harness.yml`](.github/workflows/ci-harness.yml)).

---

## 🌐 Browser Support

**Fin Tank** targets **Baseline Widely Available** modern evergreen browsers (matching Vite 8's default build target):

| Browser | Minimum Version | Notes |
| --- | --- | --- |
| **Chrome** (Desktop & Android) | `111+` | Full support including PWA install, App Shortcuts, and Passkeys |
| **Edge** (Chromium) | `111+` | Full support including PWA install and Passkeys |
| **Firefox** | `114+` | Full web app & Passkeys support (desktop PWA install is not natively supported by Firefox) |
| **Safari** (macOS) | `16.4+` | Full support including Passkeys and macOS Sonoma+ Web Apps |
| **Safari on iOS / iPadOS** | `16.4+` | Full responsive PWA support via *Share → Add to Home Screen* (`100dvh`, safe-area insets, Passkeys) |

- **Mobile & PWA notes**: Third-party iOS browsers (Chrome, Edge, Firefox on iOS) use WebKit and follow the **iOS `16.4+`** baseline; use Safari for installing the PWA via *Add to Home Screen*. Social in-app WebViews (e.g., LINE, Instagram, Facebook) may block **Passkeys (WebAuthn)**, **Google OIDC**, and PWA installation—open in your system browser (Safari / Chrome) instead.
- **Required browser capabilities**: ES Modules, CSS Cascade Layers (`@layer`), dynamic viewport units (`dvh`), `localStorage`, `WebSocket` (shared ledger live updates), `Service Worker` (PWA offline shell), and `WebAuthn` (Passkey login; requires HTTPS or `localhost`).
- **Unsupported**: Internet Explorer and legacy pre-Chromium Edge.

---

## 🚀 Local Quick Start

### 1. Install Dependencies

This repository uses **Yarn v4**. If Yarn is not installed globally, prefix commands with `npx yarn`:

```bash
npx yarn install
```

### 2. Initialize Local D1 & Optional Demo Data

```bash
# Clean schema only
npx yarn db:local:reset

# Or reset + seed demo account & sample data
npx yarn db:local:smoke:reset
```

Demo account credentials: **`test@example.com`** / **`password123`**.

### 3. Configure Local Env Vars

Copy [`apps/web/.dev.vars.example`](apps/web/.dev.vars.example) to `apps/web/.dev.vars` (gitignored). Defaults to `REGISTER_MODE=open`.

### 4. Start Dev Servers

`yarn dev` depends on the `USER_PRESENCE` Durable Object worker—**start `dev:presence` first**, then `dev`:

```bash
# Terminal 1: start UserPresence Durable Object worker (port 8790)
npx yarn dev:presence

# Terminal 2: start Pages Functions + Vite proxy (port 8788)
npx yarn dev
```

Open **`http://127.0.0.1:8788`** (do not open Vite's `:5173` directly, as it does not serve `/api/*`).

---

## ☁️ Self-Hosting on Cloudflare

All tracked `wrangler.toml` files contain safe placeholders only (`00000000-0000-0000-0000-000000000000` and `example.com`). Copy them to gitignored `wrangler.local.toml` files before deploying—`scripts/wrangler-deploy.mjs` automatically uses `wrangler.local.toml` and refuses to deploy if placeholders remain.

For the complete step-by-step CLI runbook (including D1/R2 provisioning, secrets, optional Mail/Cron/Passkey/OIDC/Finnhub add-ons, post-deploy smoke checks, and multi-machine Bitwarden backup/restore), see **[docs/cloudflare-setup.md](docs/cloudflare-setup.md)**.

```bash
npx yarn deploy:presence   # UserPresence Durable Object Worker (apps/presence/)
npx yarn deploy:mail       # Transactional mail Worker (apps/mail/, optional)
npx yarn deploy:cron       # Monthly net-worth snapshot Worker (apps/cron/, optional)
npx yarn deploy            # Pages SPA + Functions (apps/web/)
```

---

## 🧪 Testing & Checks

```bash
npx yarn test:harness          # Biome + Vitest + tsc
npx yarn test                  # Vitest (unit / functions / Workers API)
npx yarn test:workers          # Workers API integration tests (local D1)
npx yarn test:e2e              # Playwright E2E (baseURL :8788)
npx yarn fallow:boundaries     # FSD layer boundary verification
npx yarn check:colors --strict # Design token check (no hardcoded hex/rgba)
```

---

## 📂 Project Structure

Full FSD six-layer guide: **[docs/fsd.md](docs/fsd.md)**.

```text
├── .github/workflows/     # CI (ci-harness.yml: PR related / main full)
├── .agents/               # Agent rules and canonical skills
├── docs/                  # cloudflare-setup, onboarding, fsd, roadmap, testing...
├── apps/web/              # @fin-tank/web: Pages SPA + Functions
│   ├── e2e/               # Playwright E2E
│   ├── functions/         # Pages Functions (api / lib / test)
│   ├── src/               # FSD layers (app / pages / widgets / features / entities / shared)
│   ├── theme/             # Design tokens + Panda recipes (SSOT -> --ft-*)
│   ├── wrangler.toml      # Safe placeholder template (use gitignored wrangler.local.toml)
│   └── panda.config.ts
├── apps/presence/         # @fin-tank/presence: UserPresence Durable Object worker
├── apps/mail/             # @fin-tank/mail: Cloudflare Email Service worker
├── apps/cron/             # @fin-tank/cron: Monthly net-worth snapshot cron worker
├── packages/              # Reserved shared packages
├── scripts/               # pages-dev-proxy, wrangler-deploy, seed-local-demo, test-harness...
├── specs/                 # Spec Kit living specifications
├── sql/                   # schema.sql, schema_reset.sql, migrate_*.sql
└── biome.json
```

---

## 🗺️ Roadmap

See [docs/roadmap.md](docs/roadmap.md) and [docs/task.md](docs/task.md) (next planned feature: Category Budgets).

## 🤝 Contributing & Security

- Contribution workflow and PR conventions: [CONTRIBUTING.md](CONTRIBUTING.md)
- Private vulnerability reporting and security boundaries: [SECURITY.md](SECURITY.md)

## 📄 License

[MIT](LICENSE) © 2025-2026 Fin Tank contributors
