# 💧 Fin Tank ── 個人財務水箱、多幣別帳本與 AI 助理

[English](README.md) | **繁體中文**

**新人從這裡開始 → [docs/onboarding.md](docs/onboarding.md)**（約 60 分鐘：概念、資料流、目錄、本機、第一個改動）。

**Fin Tank** 是一款可自架於 **Cloudflare Pages + D1** 的個人與共享財務工作區。核心將傳統流水帳升級為以 **「水箱 (Tanks)」** 為核心的資金流向管理，結合交易流水、月度統計、投資持倉、貸款、排程補登、退休試算、共享帳本／投資簿、站內 AI「聊聊」助理，以及 OAuth 2.1 + MCP 外部 AI 整合。

變更紀錄見 [CHANGELOG.md](CHANGELOG.md)；文件索引見 [docs/README.md](docs/README.md)；**產品用語**見 [docs/glossary.md](docs/glossary.md)；**設計模式**見 [docs/patterns.md](docs/patterns.md)；產品路線見 [docs/roadmap.md](docs/roadmap.md)；測試策略見 [docs/testing.md](docs/testing.md)；手機 UI 規範見 [docs/mobile-ui.md](docs/mobile-ui.md)；**前端目錄（FSD／Fallow）**見 [docs/fsd.md](docs/fsd.md)。新功能走 **Spec Kit**（[`.specify/memory/constitution.md`](.specify/memory/constitution.md)、`specs/`）。

---

## 📸 畫面預覽

| 桌機總覽（`/dashboard`） | 個人水箱、持倉與交易流水（`/personal`） |
| --- | --- |
| ![桌機總覽](docs/assets/demo-dashboard-zh.png) | ![個人工作區](docs/assets/demo-personal-zh.png) |

<details>
<summary>📱 手機響應式 PWA 畫面（<code>&lt; 768px</code>）</summary>

<img src="docs/assets/demo-mobile-zh.png" alt="手機 PWA 總覽" width="320" />

</details>

---

## ✨ 核心功能

1. **💧 水箱與交易流水**：多幣別水箱、銀行與信用卡管理、可自訂水箱類型（`tank_types`）。主欄以時間序流水記帳／修正，支援群組科目篩選、月度統計（科目×月投影）與淨資產歷史快照。
2. **🕒 排程自動補登**：收支／轉帳／投資三種規則；支援每日／每週／每月／每年及自訂間隔，依裝置時區解讀日期並以決定性 ID 自動補登漏掉期次。
3. **📈 個人投資持倉與貸款**：個人持倉買賣扣／入可投資水箱，支援配息、手續費、已實現損益與編輯／取消買入的全程重放；個人貸款支援階梯利率、寬限期與提前清償。
4. **📒 共享帳本與共享投資簿**：獨立於個人總帳的共享帳本（台幣／外幣／手續費、per-ledger 科目、R2 非公開收據圖、Owner 關閉帳本與暫停共編），搭配 `UserPresence` Durable Object WebSocket 即時推送；共享投資簿各自追蹤資本帳戶與區段損益。
5. **🌅 退休試算工作區**：`/retirement` 提供退休現金流與提領試算。
6. **💬 站內「聊聊」AI 財務助理**：基於 Cloudflare **Workers AI**（`AI` binding），支援口語查帳、收據圖片分析與記帳提案草稿卡（人工確認後才寫入 D1）。浮動聊天面板採按需 lazy-load，不影響首屏載入。
7. **🔐 現代認證與安全**：Email 密碼登入、**Passkey (WebAuthn)**、**Google OIDC**（選填）、敏感操作 **Step-Up 步進驗證**、裝置工作階段管理與稽核日誌。
8. **🤖 外部 AI Agent 整合（OAuth 2.1 + MCP）**：內建 OAuth 2.1 與 MCP Server，支援細粒度 scope、水箱／帳本資源限縮、授權管理與稽核紀錄。
9. **📱 桌機 + 手機響應式 PWA 與多主題外觀**：桌機為可收合左側欄（`/dashboard`／`/personal`／`/share`／`/schedule`／`/retirement`／`/settings`），窄螢幕（`< 768px`）為底部導覽列 PWA（`總覽`／`個人`／`共享`／`更多`）；內建三組 WCAG AA 主題預設（**澄澈水滴**預設、**靜謐蓄水池**與**暖紙本**），支援首繪前零閃爍載入與跨裝置帳號同步。
10. **🌐 多國語言支援（`en`／`zh-TW`／`ja`／`ko`）**：雙層按需載入 `i18next` 語言包（16 組 namespace × 4 語系共 64 個獨立 Vite chunk）、登入頁／側欄／設定即時語系切換、`Accept-Language` 驅動 AI 聊聊 System Prompt 與多語交易信，以及向後相容的 API 錯誤碼映射。

---

## 🛠️ 技術棧 (Tech Stack)

* **前端**：React 19 + TypeScript 7 + Vite 8（Yarn v4 workspaces：`@/` → `apps/web/src/`；`#fn/` → `apps/web/functions/lib/`）、Panda CSS、Ark UI（`AppSelect`）、nuqs、Zustand（單一 `shared/model/finance` store + persist）、`currency.js`、`react-router-dom` v7、`vite-plugin-pwa`
* **後端與基礎設施**：Cloudflare Pages Functions + D1 (SQLite) + R2（收據圖）+ Durable Objects（`UserPresence`）+ Workers AI（`AI`）+ Email Service（`apps/mail`）+ Cron Trigger（`apps/cron`）
* **規範與測試**：Biome（Linter & Formatter）、Fallow（FSD 邊界檢查）、Husky + lint-staged、Vitest（單元／Workers API 整合測）、Playwright E2E；CI 見 [`.github/workflows/ci-harness.yml`](.github/workflows/ci-harness.yml)

---

## 🌐 瀏覽器支援 (Browser Support)

**Fin Tank** 以 **Baseline Widely Available** 現代常青瀏覽器為目標（對應 Vite 8 預設建置目標）：

| 瀏覽器 | 最低版本 | 說明 |
| --- | --- | --- |
| **Chrome**（桌機與 Android） | `111+` | 完整支援，包含 PWA 安裝、App Shortcuts 與 Passkey |
| **Edge**（Chromium） | `111+` | 完整支援，包含 PWA 安裝與 Passkey |
| **Firefox** | `114+` | 完整支援網頁與 Passkey（桌機版 Firefox 原生不支援 PWA 安裝） |
| **Safari**（macOS） | `16.4+` | 完整支援，包含 Passkey 與 macOS Sonoma+ 網頁 App |
| **Safari（iOS / iPadOS）** | `16.4+` | 支援響應式 PWA（透過「分享 → 加入主畫面」安裝，支援 `100dvh`、安全區與 Passkey） |

* **手機與 PWA 備註**：iOS 第三方瀏覽器（Chrome、Edge、Firefox for iOS）採用 WebKit 引擎，最低版本同樣對齊 **iOS `16.4+`**；安裝 PWA（加入主畫面）建議使用原生 Safari。社群內建 WebView（如 LINE、Instagram、Facebook）可能阻擋 **Passkey（WebAuthn）**、**Google OIDC 登入**與 PWA 安裝，請改以系統瀏覽器（Safari／Chrome）開啟。
* **必要瀏覽器能力**：ES Modules、CSS Cascade Layers（`@layer`）、動態視窗單位（`dvh`）、`localStorage`、`WebSocket`（共享帳本即時推送）、`Service Worker`（PWA 離線殼層）與 `WebAuthn`（Passkey 登入，需 HTTPS 或 `localhost`）。
* **不支援**：Internet Explorer 與舊版非 Chromium Edge。

---

## 🚀 本機快速開始

### 1. 安裝依賴

本專案使用 **Yarn v4**，若未全域安裝 yarn，請統一使用 `npx yarn`：

```bash
npx yarn install
```

### 2. 初始化本地 D1 與示範資料

```bash
npx yarn db:local:reset
# 等同：sql/schema_reset.sql → sql/schema.sql
```

建立一組本機示範帳號與測試資料（可選）：

```bash
# 首次或 schema 變更後：reset 再 seed
npx yarn db:local:smoke:reset

# 已有 schema、只補 demo 資料
npx yarn db:local:seed:demo
```

示範帳號：**`test@example.com`** / **`password123`**。

### 3. 設定本地變數

複製 [`apps/web/.dev.vars.example`](apps/web/.dev.vars.example) 為 `apps/web/.dev.vars`（已 gitignore）。預設 `REGISTER_MODE=open`。

### 4. 啟動開發伺服器

`yarn dev` 依賴 `USER_PRESENCE` Durable Object worker，**請先啟動 `dev:presence`，就緒後再啟動 `dev`**：

```bash
# 終端機 1：先啟動 presence worker（port 8790）
npx yarn dev:presence

# 終端機 2：啟動 Pages Functions + Vite proxy（port 8788）
npx yarn dev
```

請開啟 **`http://127.0.0.1:8788`**（不要只開 Vite 的 `:5173`，該埠沒有 `/api/*`）。腳本已透過 `scripts/pages-dev-proxy.mjs` 處理 `pages_build_output_dir` 暫時隱藏，確保改動即時熱重載。

---

## ☁️ 自架部署到 Cloudflare (Self-Hosting)

> 🤖 **交給 AI Agent 一鍵協助部署**：完整步驟、CLI 指令、選填 Worker 與部署後驗證腳本已整理為 AI 可讀手冊 **[docs/cloudflare-setup.md](docs/cloudflare-setup.md)**。你可以直接請 Claude Code / Cursor / Codex / Antigravity：
> ```text
> 請閱讀 docs/cloudflare-setup.md，幫我把 Fin Tank 部署到我的 Cloudflare 帳號。
> ```

本倉庫追蹤的 `wrangler.toml` 皆使用安全佔位符（`00000000-0000-0000-0000-000000000000` 與 `example.com`），**不包含任何私人帳號資訊**。部署前請複製為已 gitignore 的 `wrangler.local.toml` 並填入你自己的設定：

1. **建立 Cloudflare 資源**：
   - D1 Database：`fin-tank-db`（記下 `database_id`）
   - R2 Bucket：`fin-tank-receipts`（維持非公開）
   - 對遠端 D1 套用 schema：`sql/schema.sql`（正式庫升級請參考 [`sql/README.md`](sql/README.md)）
2. **建立本地部署設定（皆已 gitignore）**：
   - `apps/web/wrangler.toml` → `apps/web/wrangler.local.toml`：填入你的 D1 `database_id`
   - `apps/cron/wrangler.toml` → `apps/cron/wrangler.local.toml`：填入你的 `PAGES_ORIGIN`
   - `apps/mail/wrangler.toml` → `apps/mail/wrangler.local.toml`：填入你的 `FROM_PASSWORD_RESET` / `FROM_REGISTRATION`（需為已加入 Cloudflare Email Service 的自有網域）
3. **部署各服務**：

```bash
npx yarn deploy:presence   # UserPresence Durable Object Worker（apps/presence/）
npx yarn deploy:mail       # 交易信 Worker（apps/mail/，選填）
npx yarn deploy:cron       # 月度淨資產快照 Worker（apps/cron/，選填）
npx yarn deploy            # Pages SPA + Functions（apps/web/）
```

`scripts/wrangler-deploy.mjs` 會自動優先使用 `wrangler.local.toml`（Pages 部署期間會暫存並還原 `wrangler.toml`），若偵測到仍為佔位符會立即拒絕部署。

### 環境變數與 Bindings 一覽

| 名稱 | 類型 | 必填 | 說明 |
|------|------|------|------|
| `DB` | Binding（D1） | 是 | `apps/web/wrangler.toml` `[[d1_databases]]`；主資料庫 |
| `AI` | Binding（Workers AI） | 聊聊 AI | `apps/web/wrangler.toml` `[ai]`；站內「聊聊」查帳、圖片分析與草稿提案 |
| `RECEIPTS` | Binding（R2） | 共享收據圖 | `apps/web/wrangler.toml` `[[r2_buckets]]`；非公開收據圖（每用戶／UTC 月 200MB 額度） |
| `USER_PRESENCE` | Binding（Durable Object） | 共享帳本即時推送 | `apps/web/wrangler.toml` `[[durable_objects.bindings]]`；指向 `fin-tank-presence` |
| `REGISTER_MODE` | Var／`.dev.vars` | 否 | `open`（本機預設）／`invite`（正式建議）／`closed` |
| `REGISTER_BOOTSTRAP_OPEN` | Var／`.dev.vars` | 否 | 設 `false` 時即使空庫也不允許無邀請註冊 |
| `RECEIPTS_ENABLED` | Var／`.dev.vars` | 否 | 設 `false` 時暫停收據上傳（DELETE 仍可用） |
| `MAIL_WORKER_URL` | Var／`.dev.vars` | 寄信（選填） | `fin-tank-mail` Worker URL（無尾斜線） |
| `MAIL_SEND_SECRET` | Secret／`.dev.vars` | 寄信（選填） | 與 mail Worker 相同的 Bearer secret |
| `CRON_SECRET` | Secret／`.dev.vars` | 排程（選填） | 與 `fin-tank-cron` Worker 相同的 Bearer secret |
| `PUBLIC_APP_ORIGIN` | Var／`.dev.vars` | 否 | 重設信與 OIDC callback 預設 origin（無尾斜線） |
| `OIDC_GOOGLE_CLIENT_ID` | Secret／`.dev.vars` | Google 登入（選填） | Google OIDC Client ID；未設則自動隱藏 Google 登入按鈕 |
| `OIDC_GOOGLE_CLIENT_SECRET` | Secret／`.dev.vars` | Google 登入（選填） | Google OIDC Client Secret |
| `OIDC_PUBLIC_ORIGIN` | Var／`.dev.vars` | 否 | OIDC callback 專用公開 origin（無尾斜線） |
| `FINNHUB_API_KEY` | Secret／`.dev.vars` | 美股報價（選填） | Finnhub API Key；用於個人美股／美股 ETF 收盤價同步（僅伺服器端呼叫） |
| `WEBAUTHN_RP_ID` | Var／`.dev.vars` | Passkey 正式環境 | WebAuthn Relying Party ID 白名單；本機開發可留空（僅限 `localhost`） |
| `WEBAUTHN_EXPECTED_ORIGINS` | Var／`.dev.vars` | Passkey 正式環境 | 逗號分隔的允許 Origin 清單（無尾斜線）；本機開發可留空（僅限 `localhost`） |

---

## 🧪 測試與品質檢查

```bash
npx yarn test:harness                  # Biome check + Vitest + tsc
npx yarn test:harness --related=origin/main
npx yarn test                          # Vitest（單元／functions／Workers API）
npx yarn test:workers                  # Workers API 整合測（getPlatformProxy + 本機 D1）
npx yarn test:e2e                      # Playwright E2E（baseURL :8788）
npx yarn fallow:boundaries             # FSD 邊界檢查
npx yarn check:colors --strict         # Design tokens 檢查（禁止硬編碼色碼）
```

詳見 [docs/testing.md](docs/testing.md)。

---

## 📂 專案結構簡介

完整 FSD 六層與 Fallow 說明見 **[docs/fsd.md](docs/fsd.md)**。

```text
├── .github/workflows/     # CI（ci-harness.yml：PR related／main full）
├── .agents/               # 規範與 canonical agent skills
├── docs/                  # fsd、requirements、roadmap、store、testing、patterns、mobile-ui…
├── apps/web/              # @fin-tank/web：Pages SPA + Functions
│   ├── e2e/               # Playwright E2E
│   ├── functions/         # Pages Functions（api／lib／test）
│   ├── src/               # FSD 六層（app／pages／widgets／features／entities／shared）
│   ├── theme/             # Design tokens + Panda recipes（SSOT → --ft-*）
│   ├── wrangler.toml      # 佔位符範本（正式請用 gitignored wrangler.local.toml）
│   └── panda.config.ts
├── apps/presence/         # @fin-tank/presence：UserPresence Durable Object worker
├── apps/mail/             # @fin-tank/mail：Cloudflare Email Service worker
├── apps/cron/             # @fin-tank/cron：月度淨資產快照排程 worker
├── packages/              # 預留共享庫
├── scripts/               # pages-dev-proxy、wrangler-deploy、seed-local-demo、test-harness…
├── specs/                 # Spec Kit 產出（spec／plan／tasks）
├── sql/                   # schema.sql、schema_reset.sql、migrate_*.sql
└── biome.json
```

---

## 🗺️ Roadmap

後續規劃見 [docs/roadmap.md](docs/roadmap.md)（例如：科目預算 Category Budgets 等）。

## 🤝 貢獻與安全

- 貢獻流程、開發環境與 PR 規範見 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 安全漏洞私下通報管道與安全邊界說明見 [SECURITY.md](SECURITY.md)。

## 📄 License

[MIT](LICENSE) © 2025-2026 Fin Tank contributors
