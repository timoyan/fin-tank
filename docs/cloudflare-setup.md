# Cloudflare Self-Hosting & AI Agent Setup Runbook

> **Audience**: This document is written as a deterministic, machine-actionable runbook for **AI coding agents** (Claude Code, Cursor, Codex, Antigravity, Gemini CLI, etc.) and human operators to provision and deploy **fin-tank** to a Cloudflare account end-to-end.
>
> **Suggested user prompt to an AI agent**:
> ```text
> Read docs/cloudflare-setup.md and help me provision and deploy fin-tank to my Cloudflare account.
> ```

---

## 0. Agent Execution Contract

If you are an AI agent executing this runbook for a user:

1. **Ask once upfront** (do not interrupt at every step). Collect the user's answers to the **Intake Checklist** below before creating any Cloudflare resources.
2. **Never commit secrets or local configs**. All real IDs, domains, and origins MUST go into gitignored `wrangler.local.toml` files (`apps/web/wrangler.local.toml`, `apps/mail/wrangler.local.toml`, `apps/cron/wrangler.local.toml`). Never edit the tracked placeholder `wrangler.toml` files.
3. **Never skip placeholder guards**. `scripts/wrangler-deploy.mjs` intentionally blocks deployment if `00000000-0000-0000-0000-000000000000` or `example.com` remains.
4. **Respect dependency order**: D1 + R2 → `wrangler.local.toml` → Remote D1 schema → `fin-tank-presence` DO Worker → Pages project & deploy → Pages secrets/vars → optional `fin-tank-mail` / `fin-tank-cron` → Smoke verification.
5. **Stop and ask the user** only when a step requires interactive browser login (`wrangler login`), Cloudflare Dashboard-only setup (enabling R2, custom domain DNS, Cloudflare Email Service domain verification, Google Cloud OAuth credentials), or user confirmation before modifying existing production resources.
6. **Package manager**: This repository uses **Yarn v4** (`packageManager: yarn@4.18.0`). Run commands via `npx yarn <script>` so global Yarn is not required. On Windows PowerShell 5.1, do not use `&&` chaining (use `;` and check `$LASTEXITCODE`).

### Intake Checklist (Ask the User Upfront)

Ask the user for these preferences in a single message (provide the defaults so they can just reply "use defaults"):

| # | Question | Default | Notes |
|---|----------|---------|-------|
| 1 | **Pages project name** | `fin-tank` | Must be unique in the user's Cloudflare account (`<name>.pages.dev`). |
| 2 | **D1 database name** | `fin-tank-db` | Main SQLite database. |
| 3 | **Custom domain?** | None (`https://<project>.pages.dev`) | Needed for Passkey RP ID, OIDC callback, and `PUBLIC_APP_ORIGIN`. |
| 4 | **Registration mode** | `invite` (recommended for production) | `invite` allows the **first user** to register freely on an empty DB, then requires invite codes. Alternatives: `open`, `closed`. |
| 5 | **Optional modules to enable now?** | Core only (D1 + Presence DO + Workers AI + R2) | Optional add-ons: (a) **R2 Receipts** (`fin-tank-receipts`, requires R2 enabled on account), (b) **Mail Worker** (`fin-tank-mail`, requires Cloudflare Email Sending on a custom domain), (c) **Cron Worker** (`fin-tank-cron`, monthly net-worth snapshot), (d) **Passkey / WebAuthn**, (e) **Google OIDC**, (f) **Finnhub US Stock Quotes**. |

---

## 1. Architecture & Resource Inventory

`fin-tank` is a Yarn v4 monorepo with **1 Pages app** and **3 auxiliary Workers**:

| Service / Resource | Workspace / Type | Required? | Purpose |
|--------------------|------------------|-----------|---------|
| **`fin-tank`** | `apps/web` (Cloudflare Pages + Functions) | **Required** | React 19 SPA + `/api/*` + `/mcp` + `/.well-known/*` backend |
| **`fin-tank-db`** | Cloudflare D1 (`DB` binding) | **Required** | Primary multi-tenant SQLite database (`sql/schema.sql`) |
| **`fin-tank-presence`** | `apps/presence` (Worker + SQLite Durable Object) | **Required** | `UserPresence` DO (`USER_PRESENCE` binding) for real-time WebSocket invalidation |
| **Workers AI** | Built-in `AI` binding | **Recommended** | In-app "聊聊" AI financial assistant, receipt image analysis, draft cards (free daily neurons included) |
| **`fin-tank-receipts`** | Cloudflare R2 (`RECEIPTS` binding) | Optional | Private receipt image storage for shared ledgers (200 MB/user/UTC month quota) |
| **`fin-tank-mail`** | `apps/mail` (Worker + `send_email` binding) | Optional | Transactional emails (password reset, email verification) via Cloudflare Email Service |
| **`fin-tank-cron`** | `apps/cron` (Worker + Cron Trigger) | Optional | Daily trigger (`5 16 * * *` UTC = `00:05` Asia/Taipei); posts monthly net-worth snapshot on the 1st of each Taipei month |

> **Cloudflare Plan Note**: Core deployment (Pages, D1, SQLite-backed Durable Objects via `new_sqlite_classes`, Workers AI free tier, R2 free tier) works on the **Cloudflare Free plan**. R2 requires adding a payment method once in the Cloudflare Dashboard to activate the free tier (10 GB/month free).

---

## 2. Pre-flight Verification

Run these commands from the repository root (`fin-tank/`):

```bash
# 1. Verify Node.js (v20+ recommended) and install workspace dependencies
node -v
npx yarn install

# 2. Verify Cloudflare authentication
npx wrangler whoami
```

- If `npx wrangler whoami` shows `You are not authenticated`, ask the user to run `npx wrangler login` (or set `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` in their shell).
- If the user has multiple Cloudflare accounts, note the target `Account ID` and export `CLOUDFLARE_ACCOUNT_ID=<id>` (or set `account_id = "<id>"` in `wrangler.local.toml`).

---

## 3. Core Setup & Deployment (Required)

### Step 1: Create the D1 Database

```bash
npx wrangler d1 create fin-tank-db
```

Extract the returned `database_id` (UUID format, e.g., `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`).

> If a database with that name already exists, list it instead:
> ```bash
> npx wrangler d1 list
> ```

### Step 2: Create the R2 Bucket (Recommended; skip if R2 is not enabled)

```bash
npx wrangler r2 bucket create fin-tank-receipts
```

- **Keep the bucket private** (do NOT enable public `r2.dev` access; images are served exclusively through authenticated Pages Functions `/api/receipt-image/*`).
- If the command fails because R2 is not yet enabled on the Cloudflare account, either:
  - Ask the user to enable R2 in **Cloudflare Dashboard → R2 Object Storage**, **OR**
  - Proceed without R2: omit the `[[r2_buckets]]` block in `apps/web/wrangler.local.toml` and set `RECEIPTS_ENABLED = "false"`.

### Step 3: Create `apps/web/wrangler.local.toml` (Gitignored)

Copy `apps/web/wrangler.toml` to `apps/web/wrangler.local.toml` and replace the placeholder `database_id` (and `name` / `database_name` / `bucket_name` if customized):

```toml
# apps/web/wrangler.local.toml (gitignored — NEVER commit)
name = "fin-tank"
compatibility_date = "2025-01-01"
compatibility_flags = ["nodejs_compat"]
pages_build_output_dir = "dist"

[[d1_databases]]
binding = "DB"
database_name = "fin-tank-db"
database_id = "<YOUR_D1_DATABASE_ID>"

[ai]
binding = "AI"

# Omit this block if you skipped R2 in Step 2
[[r2_buckets]]
binding = "RECEIPTS"
bucket_name = "fin-tank-receipts"

[[durable_objects.bindings]]
name = "USER_PRESENCE"
class_name = "UserPresence"
script_name = "fin-tank-presence"

[vars]
REGISTER_MODE = "invite"
# PUBLIC_APP_ORIGIN = "https://your-domain.com"
# RECEIPTS_ENABLED = "false"   # Uncomment if you omitted R2
```

> **How `scripts/wrangler-deploy.mjs` works**:
> - For `apps/web` (`pages`), it detects `apps/web/wrangler.local.toml`, backs up `wrangler.toml`, temporarily swaps in `wrangler.local.toml` during `wrangler pages deploy`, and restores the tracked placeholder `wrangler.toml` on exit.
> - **Wrangler 4 Pages `[vars]` note**: Any plaintext variables placed under `[vars]` in `wrangler.local.toml` are synced on every deploy. Keep **secrets** out of `wrangler.local.toml` and set them via `wrangler pages secret put` (Step 7).

### Step 4: Initialize the Remote D1 Schema

Run `sql/schema.sql` against the **remote** D1 database from the repository root:

```bash
npx wrangler d1 execute fin-tank-db --remote --config apps/web/wrangler.local.toml --file=sql/schema.sql
```

> **IMPORTANT**: For a brand-new database, run **ONLY** `sql/schema.sql`. Do **NOT** run `sql/migrate_*.sql` — all historical migrations are already folded into `sql/schema.sql`. (See `sql/README.md` for upgrading pre-existing databases.)

Verify tables were created:

```bash
npx wrangler d1 execute fin-tank-db --remote --config apps/web/wrangler.local.toml --command="SELECT count(*) AS table_count FROM sqlite_master WHERE type='table';"
```

Expect `table_count > 20`.

### Step 5: Deploy the `fin-tank-presence` Durable Object Worker

Deploy `apps/presence` **before** deploying `apps/web` so the `USER_PRESENCE` Durable Object script exists when Pages binds to it:

```bash
npx yarn deploy:presence
```

`apps/presence/wrangler.toml` contains no account-specific secrets or domains, so it deploys directly. Record its deployed URL (e.g., `https://fin-tank-presence.<subdomain>.workers.dev`).

### Step 6: Create the Pages Project & Deploy `apps/web`

1. Create the Pages project (skip if it already exists):

```bash
npx wrangler pages project create fin-tank --production-branch=main
```

2. Build and deploy:
   - If the Pages project name is the default `fin-tank`:
     ```bash
     npx yarn deploy
     ```
   - If the user chose a **custom** Pages project name `<custom-name>`:
     ```bash
     npx yarn build
     # Run from apps/web:
     node ../../scripts/wrangler-deploy.mjs pages --project-name=<custom-name> --branch=main
     ```

Record the deployed production URL (e.g., `https://fin-tank.pages.dev` or the user's custom domain).

### Step 7: Configure Pages Secrets & Plaintext Variables

Set any secrets via CLI (these are encrypted and never stored in `wrangler.local.toml`):

```bash
# Example syntax (run for each secret you need):
npx wrangler pages secret put <SECRET_NAME> --project-name=fin-tank
```

Alternatively, manage variables and secrets in **Cloudflare Dashboard → Workers & Pages → `<project>` → Settings → Variables and Secrets**.

#### Complete Pages Environment Variable Reference

| Variable | Kind | Required? | Default / Behavior |
|----------|------|-----------|--------------------|
| `REGISTER_MODE` | Var | Recommended | `invite` (recommended for prod), `open` (local dev default), or `closed`. |
| `REGISTER_BOOTSTRAP_OPEN` | Var | No | Defaults to open when DB has `0` users under `invite` mode so the first admin can register. Set `"false"` to disable even on an empty DB. |
| `PUBLIC_APP_ORIGIN` | Var | Recommended | Public app origin without trailing slash (e.g. `https://fin-tank.example.com`). Used in password-reset links and OIDC fallback. |
| `RECEIPTS_ENABLED` | Var | No | Set `"false"` to disable receipt uploads (deletes remain enabled). |
| `WEBAUTHN_RP_ID` | Var | Passkey (prod) | Relying Party ID (hostname without scheme/port, e.g. `fin-tank.example.com`). Empty = `localhost` only. |
| `WEBAUTHN_EXPECTED_ORIGINS` | Var | Passkey (prod) | Comma-separated allowed origins without trailing slash (e.g. `https://fin-tank.example.com`). Empty = `localhost` only. |
| `WEBAUTHN_RP_NAME` | Var | No | Display name shown in browser Passkey prompt (default: `Fin Tank`). |
| `MAIL_WORKER_URL` | Var | Mail (optional) | Deployed `fin-tank-mail` Worker URL without trailing slash. |
| `MAIL_SEND_SECRET` | **Secret** | Mail (optional) | Shared random Bearer token matching `fin-tank-mail`. |
| `CRON_SECRET` | **Secret** | Cron (optional) | Shared random Bearer token matching `fin-tank-cron`. |
| `OIDC_GOOGLE_CLIENT_ID` | **Secret** | Google OIDC (optional) | Google OAuth 2.0 Client ID. If unset, Google login button is hidden. |
| `OIDC_GOOGLE_CLIENT_SECRET` | **Secret** | Google OIDC (optional) | Google OAuth 2.0 Client Secret. |
| `OIDC_PUBLIC_ORIGIN` | Var | No | Explicit origin for OIDC callback if different from `PUBLIC_APP_ORIGIN`. |
| `FINNHUB_API_KEY` | **Secret** | US Stock Sync (optional) | Finnhub API key for US stock/ETF close price sync (server-side only). |

> **Tip for generating secrets**: Use Node to generate 32-byte hex secrets:
> ```bash
> node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
> ```

---

## 4. Optional Add-on Services

Deploy only the add-ons requested by the user.

### Step 8 (Optional): Transactional Mail Worker (`apps/mail`)

Enables password-reset emails and registration email verification.

**Prerequisite (Dashboard)**: The user must have a domain on Cloudflare with **Cloudflare Email Service (Email Sending)** enabled so the `[[send_email]]` binding is authorized to send from that domain.

1. Create `apps/mail/wrangler.local.toml` (gitignored):
   ```toml
   name = "fin-tank-mail"
   main = "src/index.ts"
   compatibility_date = "2026-04-07"
   compatibility_flags = ["nodejs_compat"]

   [[send_email]]
   name = "EMAIL"

   [vars]
   FROM_PASSWORD_RESET = "fin-tank-password@<YOUR_VERIFIED_DOMAIN>"
   FROM_REGISTRATION = "noreply@<YOUR_VERIFIED_DOMAIN>"
   ```
2. Deploy the mail worker:
   ```bash
   npx yarn deploy:mail
   ```
   Record its URL (e.g., `https://fin-tank-mail.<subdomain>.workers.dev`).
3. Generate a shared `MAIL_SEND_SECRET` and set it on **both** `fin-tank-mail` and Pages:
   ```bash
   # On fin-tank-mail:
   npx wrangler secret put MAIL_SEND_SECRET --config apps/mail/wrangler.local.toml

   # On Pages:
   npx wrangler pages secret put MAIL_SEND_SECRET --project-name=fin-tank
   ```
4. Add `MAIL_WORKER_URL` and `PUBLIC_APP_ORIGIN` (no trailing slash) to `apps/web/wrangler.local.toml` `[vars]` (or Pages Dashboard) and re-run `npx yarn deploy`.

### Step 9 (Optional): Monthly Net-Worth Snapshot Cron Worker (`apps/cron`)

Triggers `POST <PAGES_ORIGIN>/api/internal/cron/net-worth-snapshot` on the 1st of every month (`00:05 Asia/Taipei`).

1. Create `apps/cron/wrangler.local.toml` (gitignored):
   ```toml
   name = "fin-tank-cron"
   main = "src/index.ts"
   compatibility_date = "2026-04-07"
   compatibility_flags = ["nodejs_compat"]

   [triggers]
   crons = ["5 16 * * *"]

   [vars]
   PAGES_ORIGIN = "https://<YOUR_APP_DOMAIN>"
   ```
2. Deploy the cron worker:
   ```bash
   npx yarn deploy:cron
   ```
3. Generate a shared `CRON_SECRET` and set it on **both** `fin-tank-cron` and Pages:
   ```bash
   # On fin-tank-cron:
   npx wrangler secret put CRON_SECRET --config apps/cron/wrangler.local.toml

   # On Pages:
   npx wrangler pages secret put CRON_SECRET --project-name=fin-tank
   ```

### Step 10 (Optional): Custom Domain, Passkey, Google OIDC, Finnhub

1. **Custom Domain (Dashboard)**:
   - Go to **Cloudflare Dashboard → Workers & Pages → `<project>` → Custom domains → Set up a custom domain**.
   - Update `PUBLIC_APP_ORIGIN` (and `PAGES_ORIGIN` in `apps/cron/wrangler.local.toml` if deployed) to `https://<your-custom-domain>`.
2. **Passkey / WebAuthn**:
   - Set in `apps/web/wrangler.local.toml` `[vars]` (or Dashboard):
     ```toml
     WEBAUTHN_RP_ID = "<your-domain-without-https>"
     WEBAUTHN_EXPECTED_ORIGINS = "https://<your-domain>"
     ```
   - Re-deploy Pages (`npx yarn deploy`).
3. **Google OIDC**:
   - In Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID (Web application):
     - **Authorized redirect URI**: `https://<your-app-origin>/api/auth/oidc/google/callback`
   - Set secrets on Pages:
     ```bash
     npx wrangler pages secret put OIDC_GOOGLE_CLIENT_ID --project-name=fin-tank
     npx wrangler pages secret put OIDC_GOOGLE_CLIENT_SECRET --project-name=fin-tank
     ```
   - Ensure `PUBLIC_APP_ORIGIN` (or `OIDC_PUBLIC_ORIGIN`) matches `https://<your-app-origin>`.
4. **Finnhub US Stock / ETF Close Price Sync**:
   - Set secret on Pages:
     ```bash
     npx wrangler pages secret put FINNHUB_API_KEY --project-name=fin-tank
     ```

---

## 5. Automated Post-Deploy Smoke Verification

Run these checks after deployment to confirm every component is wired correctly:

```bash
# 1. Verify Pages Functions + Remote D1 binding + Registration config
curl -fsS "https://<YOUR_APP_ORIGIN>/api/auth/register-config"
# Expected HTTP 200 JSON (on fresh DB with REGISTER_MODE=invite):
# {"mode":"invite","bootstrap_open":true,"oidc_providers":[]}

# 2. Verify Presence Durable Object Worker
curl -fsS "https://fin-tank-presence.<YOUR_SUBDOMAIN>.workers.dev/"
# Expected: fin-tank-presence: UserPresence DO worker

# 3. (If deployed) Verify Mail Worker
curl -fsS "https://fin-tank-mail.<YOUR_SUBDOMAIN>.workers.dev/"
# Expected: fin-tank-mail: transactional mail worker

# 4. (If deployed) Verify Cron Worker
curl -fsS "https://fin-tank-cron.<YOUR_SUBDOMAIN>.workers.dev/"
# Expected: fin-tank-cron: scheduled worker
```

### First-User Bootstrap Check

1. Open `https://<YOUR_APP_ORIGIN>/` in a browser.
2. Register the **first account** (when `REGISTER_MODE=invite` and the DB has 0 users, `bootstrap_open` is `true`, so no invite code is needed).
3. After the first user registers, re-check `GET /api/auth/register-config` — `bootstrap_open` will automatically become `false`. Future users can be invited from `/settings` (Registration Invites).
4. Verify git status is clean (`git status`) so no `wrangler.local.toml` or backup file was accidentally tracked.

---

## 6. Ongoing Updates & Troubleshooting

### Updating a Deployed Instance

```bash
git pull origin main
npx yarn install
# If sql/schema.sql added new tables/columns since your last deploy, check sql/README.md before deploying.
npx yarn deploy:presence   # Only needed if apps/presence or UserPresence DO changed
npx yarn deploy
```

### Troubleshooting Table

| Symptom | Root Cause | Fix |
|---------|------------|-----|
| `Refusing to deploy ... still has placeholder database_id` | `apps/web/wrangler.local.toml` missing or still contains `00000000-0000-0000-0000-000000000000` | Copy `wrangler.toml` → `wrangler.local.toml` and insert real D1 `database_id`. |
| `Refusing to deploy ... still contains placeholder "example.com"` | `apps/mail` or `apps/cron` `wrangler.local.toml` still has `example.com` | Replace with your actual domain/origin in `wrangler.local.toml`. |
| `npx wrangler r2 bucket create` fails with R2 not enabled | R2 has not been activated on the Cloudflare account | Enable R2 in Cloudflare Dashboard, or remove `[[r2_buckets]]` from `apps/web/wrangler.local.toml` and set `RECEIPTS_ENABLED = "false"`. |
| Pages deploy fails referencing `fin-tank-presence` | `apps/presence` was not deployed before `apps/web` | Run `npx yarn deploy:presence` first, then `npx yarn deploy`. |
| `GET /api/auth/register-config` returns 500 `no such table: users` | Remote D1 schema not initialized | Run Step 4 (`wrangler d1 execute ... --remote --file=sql/schema.sql`). |
| Passkey registration fails on production domain | `WEBAUTHN_RP_ID` or `WEBAUTHN_EXPECTED_ORIGINS` unset | Set both vars to match the production hostname/origin (no trailing slash) and redeploy. |
| Google login button does not appear | `OIDC_GOOGLE_CLIENT_ID` / `OIDC_GOOGLE_CLIENT_SECRET` not set on Pages | Set both secrets via `wrangler pages secret put` (takes effect on next deployment or immediately in Dashboard). |
| `npx yarn deploy` deploys to wrong Pages project name | `apps/web/package.json` passes `--project-name=fin-tank` | Run `npx yarn build`, then inside `apps/web` run `node ../../scripts/wrangler-deploy.mjs pages --project-name=<your-name> --branch=main`. |

---

## 7. Multi-Machine Workflow (Backing Up & Restoring `wrangler.local.toml`)

Because `wrangler.local.toml` files are gitignored, you need them on any machine you deploy from. (All Cloudflare Secrets such as `MAIL_SEND_SECRET`, `CRON_SECRET`, `OIDC_GOOGLE_*`, and `FINNHUB_API_KEY` live in Cloudflare's cloud and do **not** need to be re-entered on new machines.)

A simple, zero-token-in-GitHub way to sync these local configs across machines is storing them in a **Bitwarden Secure Note** (works on the free tier — no file attachment add-on needed).

### Backing Up to Bitwarden

1. Bundle all existing `wrangler.local.toml` files directly to your clipboard (without printing them to terminal history):
   - **Windows (PowerShell)**:
     ```powershell
     @("apps/web/wrangler.local.toml","apps/cron/wrangler.local.toml","apps/mail/wrangler.local.toml") |
       Where-Object { Test-Path $_ } |
       ForEach-Object { "=== $_ ===`n" + (Get-Content $_ -Raw) } |
       Set-Clipboard
     ```
   - **macOS (`pbcopy`) / Linux (`xclip`)**:
     ```bash
     for f in apps/web/wrangler.local.toml apps/cron/wrangler.local.toml apps/mail/wrangler.local.toml; do
       [ -f "$f" ] && printf '=== %s ===\n%s\n\n' "$f" "$(cat "$f")"
     done | pbcopy   # on Linux, replace pbcopy with: xclip -selection clipboard
     ```
2. In Bitwarden, click **+ New Item → Secure Note**, name it `fin-tank — wrangler.local.toml`, paste into **Notes**, optionally enable **Master password re-prompt**, and save.
3. Clear your clipboard afterward (e.g., PowerShell `Set-Clipboard -Value ""`).

### Restoring on a New Machine

After cloning the repo, running `npx yarn install`, and authenticating with `npx wrangler login`:

#### Option A: Clipboard One-Liner (No CLI required)

Copy the full `Notes` text from Bitwarden, then run from the repo root:

- **Windows (PowerShell)**:
  ```powershell
  $raw = Get-Clipboard -Raw
  [regex]::Matches($raw, '(?ms)^=== ([^\r\n]+) ===\r?\n(.*?)(?=(?:^=== [^\r\n]+ ===|\z))') | ForEach-Object {
    $p = $_.Groups[1].Value.Trim()
    [System.IO.File]::WriteAllText((Join-Path (Get-Location) $p), $_.Groups[2].Value.TrimEnd() + "`n", (New-Object System.Text.UTF8Encoding($false)))
    "Restored $p"
  }
  ```
- **macOS / Linux (`awk`)**:
  ```bash
  pbpaste | awk '
    /^=== .* ===$/ {
      if (out) close(out)
      out = substr($0, 5, length($0) - 8)
      print "Restored " out > "/dev/stderr"
      next
    }
    out { print > out }
  '
  ```

#### Option B: Bitwarden CLI (`bw`)

```bash
# Install once: winget install Bitwarden.CLI  (or: brew install bitwarden-cli / npm i -g @bitwarden/cli)
bw login
# PowerShell: $env:BW_SESSION = (bw unlock --raw)
# bash/zsh:   export BW_SESSION="$(bw unlock --raw)"

bw get notes "fin-tank — wrangler.local.toml"
```

Pipe the output into the restore script above (or paste each section into its matching `wrangler.local.toml`), then deploy normally with `npx yarn deploy`.
