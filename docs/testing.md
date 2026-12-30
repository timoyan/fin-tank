# 測試策略（Testing）

本專案測試分層對齊 [`requirements.md`](./requirements.md) §4：

- **單元測試（Vitest）**：狀態運算、金額／投影、權限、排程、草稿解析、可 mock 的 API wrapper
- **元件煙測（RTL）**：精選表單／閘道 UI 的使用者行為（不 mount 整頁 `App`）
- **E2E（Playwright）**：登入、記帳、轉帳、排程防重、同步等核心使用者路徑

不以拉高全庫 `apps/web/src/` statements % 為 KPI（大型 UI 會永遠拉低數字）；盯**核心目錄**與 CI 全綠。

---

## 指令

```bash
npx yarn test              # Vitest 單元測（含 functions 純 helper + *.api.test.ts）
npx yarn test:related --base origin/main   # 只跑與 base...HEAD 相關的測（CI PR 同邏輯）
npx yarn test:related-staged               # 只跑與 staged .ts/.tsx 相關的測（pre-commit）
npx yarn test:workers      # 僅 Workers API 整合測（getPlatformProxy＋D1）
npx yarn test:aux-workers  # 輔助 Worker 單元測（apps/cron + apps/mail）
npx yarn test:coverage     # 覆蓋率（text + coverage/index.html + lcov）
npx yarn test:e2e          # Playwright（baseURL = wrangler pages :8788，非 Vite :5173）
npx yarn test:harness      # lint + format check + vitest + aux-workers（shard 1／未分片）+ 4 workspace tsc
npx yarn test:harness --related=origin/main  # 同上，但 Vitest 改 related
npx yarn check:bundle      # 檢查 dist 入口 JS/CSS、初始總量、最大 chunk gzip 預算與 web-vitals 延遲拆包（需先 yarn build）
```

**本地 smoke 資料**：`npx yarn db:local:smoke:reset`（或 `db:local:seed:demo`）→ 登入 `test@example.com`／`password123`。見根目錄 README §快速開始。

`pre-commit`：`lint-staged` → `biome check --error-on-warnings .`（check）→ `yarn typecheck`（`web`、`cron`、`mail`、`presence` 四個 workspace）→ `yarn test:related-staged`（staged `apps/web` `.ts`／`.tsx` 的 `vitest related`；若 staged 含 `apps/cron` 或 `apps/mail` `.ts` 亦會執行對應 workspace 單元測；見 `.husky/pre-commit`、`.cursor/rules/commit-checks.mdc`）。`pre-push` 不再重複這些檢查。

**CI**（[`.github/workflows/ci-harness.yml`](../.github/workflows/ci-harness.yml)）：
- **pull_request → `main`**：先 `test-related --plan` 輸出 `mode` 與 `workers`  
  - `related` → 單 job `test:harness --related=<base.sha>`（無 `apps/web` TS 則跳過 Vitest）；若同時觸及 `apps/web/functions/`、`apps/web/src/shared/sync/` 或 `apps/web/src/shared/sharing/`（`workers == 'true'`），加跑 `verify-workers`（`yarn run test:workers`；`sql/` 與 `wrangler*.toml` 會直接進下方 `full` 模式）  
  - `full` → 雙 shard 全量 `yarn test:harness`（含全數 12 支 Workers API `*.api.test.ts`；觸及 `sql/`、lockfile、`wrangler*.toml`、vitest config、或檔數過多）
- **push → `main`**：全量 `yarn test:harness`，雙 job matrix `--shard=1/2`／`--shard=2/2`（已含全數 `*.api.test.ts`；`paths-ignore` 排除純 Markdown／文件目錄）
- **schedule / workflow_dispatch**：每日 UTC 19:00（台北 03:00）夜間排程與手動觸發皆執行 `verify-workers`（`yarn run test:workers`）
- **bundle 預算檢查（`check-bundle`）**：於 `pull_request`、`push`（`main`）與 `workflow_dispatch` 執行 `yarn build && yarn check:bundle`，守住入口 JS/CSS、初始載入總量、最大單一 chunk 的 gzip 上限與 `web-vitals` 延遲拆包不外洩至首屏

```mermaid
flowchart TD
  trigger(["GitHub event"]) --> kind{"Event type?"}

  kind -->|"pull_request to main"| plan["plan-pr: test-related --plan"]
  kind -->|"push to main"| paths{"paths-ignore docs/md/specs?"}
  kind -->|"schedule / workflow_dispatch"| workersNightly["verify-workers: yarn run test:workers"]

  paths -->|yes| skipMain(["Skip CI"])
  paths -->|no| mainFull["verify-main: test:harness --shard"]

  plan --> mode{"mode?"}
  mode -->|related| prRelated["verify-pr-related: harness --related"]
  mode -->|related + workers=true| workersPr["verify-workers: yarn run test:workers"]
  mode -->|"full: infra, lockfile, sql, wrangler, or huge diff"| prFull["verify-pr-full: harness --shard"]

  prRelated --> harnessR["Biome, Panda, Vitest related or skip, Fallow, colors, typecheck"]
  prFull --> harnessF1["shard 1/2 full harness (includes *.api.test.ts)"]
  prFull --> harnessF2["shard 2/2 full harness (includes *.api.test.ts)"]
  mainFull --> harnessM1["shard 1/2 full harness (includes *.api.test.ts)"]
  mainFull --> harnessM2["shard 2/2 full harness (includes *.api.test.ts)"]
```

> Preview tip: VS Code 內建 Markdown preview 需 **1.121+** 才內建 Mermaid；較舊版請裝 [Markdown Preview Mermaid Support](https://marketplace.visualstudio.com/items?itemName=bierner.markdown-mermaid)。若仍空白，用 **Open Preview**（不是純文字編輯器）。

本地亦可 `yarn test:harness --shard=1/2` 或設 `VITEST_SHARD`。CHANGELOG 新條目用 PR 編號連結，不寫新的 commit SHA，也沒有 stamp bot。不要把 `[skip ci]` 放在 PR tip，否則整個 `pull_request` workflow 不會啟動。

Vitest 分為 `web-dom`（`jsdom`，供 React 元件與 Hook 測試）、`web-unit`（`node`，供純函式與 Store 測試）與 `functions`（`node`，Cloudflare Workers API）專案，採用 `threads` pool 加速執行；前端 DOM 測試透過 [`apps/web/src/test/setup.ts`](../apps/web/src/test/setup.ts) 載入 `@testing-library/jest-dom/vitest`，Node 單元測試透過 [`apps/web/src/test/setup-node.ts`](../apps/web/src/test/setup-node.ts) 提供輕量記憶體 Storage。

---

## 慣例

1. **colocated**：`foo.ts` 旁 `foo.test.ts`／`foo.test.tsx`（或 `foo.ledger.test.ts`）；不另建巨大 `__tests__` 樹。
2. **優先純邏輯**：金額、投影、權限、排程 ID、草稿解析；layout／文案不為覆蓋率硬測。
3. **Mock 邊界**：`fetch`／`api`／`navigator.onLine`；不打真實 D1／LLM。
4. **不重複**：`store.test.ts` 已有的 CRUD／buy-sell，helper 測不重寫整段流程；E2E 已蓋的儀表板／drawer 不重做 RTL。
5. **改到的純函式**：PR 必須帶測；必要時對該檔看 `test:coverage`。
6. **執行期 schema（Valibot）**：信任邊界（auth body、ledger `pay_splits`／`cost_shares`、sync change row）以 Valibot 驗證；前後端各有一份 schema（SPA 不能 `#fn/*`）。規格見 [`specs/001-runtime-schema-valibot.md`](../specs/001-runtime-schema-valibot.md)。

---

## React Testing Library

1. **查詢優先**：`getByRole`／`getByLabelText`／`getByText`；避免 `container.querySelector`。
2. **互動**：`@testing-library/user-event` 優先於 `fireEvent`。
3. **Mock**：元件測用 `vi.mock` 隔離 auth／api；不斷言實作細節。
4. **範圍**：hook 用 `renderHook`；UI 僅精選可隔離元件（如 `LoginPage`、`MobileLayout`）。不 mount `App`／`DesktopLayout`。

---

## 優先佇列

| 優先 | 範圍 | 方式 |
|------|------|------|
| P0 | `core/state` helpers、splits、voice parse／fetch | 新邏輯必帶測 |
| P1 | `persistMerge`、`ledgerInviteApi`、`financeActions` 高風險／`mergeServerData`／`recordDividend`、`scheduleNormalize`、`sessionStore` | 已有專測；改到再補 |
| P2 | `useSyncWhileVisible` | `@testing-library/react`（Web Speech 已移除，見 paste-draft 定案） |
| P3 | 精選 UI 煙測（`LoginPage`、`MobileLayout`） | RTL + user-event |
| E2E／另軌 | 見下方「Workers Miniflare／E2E 登入後路徑」加深計畫 | Playwright／Vitest＋D1 |

---

## Workers Miniflare／E2E 登入後路徑（可選加深）

現況：純 helper 已測；**A0／A1／A2／A3／A4／B0／B1／B2／B-portfolio／B3／B4／B-retirement** 已落地（`functions/test/harness.ts`、`auth.api.test.ts`、`sync.api.test.ts`、`ledgers/sharing.api.test.ts`、`portfolio-books/sharing.api.test.ts`、登入後 `e2e/app.spec.ts`、`e2e/funding-008.spec.ts`、`e2e/b3-b4-retirement.spec.ts`）。

原則：Miniflare／platform proxy 負責 **API＋DB 契約**；Playwright 負責 **瀏覽器＋cookie＋UI**；不重複測同一決策兩遍（`syncHelpers` 已有單元測則 API 測只驗「接到 HTTP／寫進 D1」）。

### Track A — Workers API（Miniflare／platform proxy）

**技術選擇（預設）：** `wrangler` `getPlatformProxy({ persist: false, remoteBindings: false, configPath: wrangler.workers-test.toml })` 取得本機 D1，於 Vitest **`node`** 環境直接呼叫 `onRequest*`；每測前 `schema_reset`＋`schema`（見 [`apps/web/functions/test/harness.ts`](../apps/web/functions/test/harness.ts)）。

不優先採用完整 `@cloudflare/vitest-pool-workers` worker 重寫：本專案是 **Pages Functions 檔案路由**，proxy＋直呼 handler 成本較低。

| 波次 | 範圍 | 狀態 |
|------|------|------|
| **A0** | Harness：`apps/web/functions/test/harness.ts`；`*.api.test.ts`（已納入 Vitest `functions` project 與 `test:harness`）；`apps/web/wrangler.workers-test.toml` | ✅ |
| **A1** | Auth：register → verify-email → login → me → logout；錯密 401；無 cookie sync／rates → 401；重複註冊 409；`REGISTER_MODE=invite` 第二人需 token | ✅ |
| **A2** | Sync 私人資料：POST push tank／transaction → GET pull `since`；LWW skip；雙用戶隔離 | ✅ |
| **A3** | Ledger：invite／accept；editor push；`sharing_paused`／`closed` 拒絕 | ✅ |
| **A4**（可選） | members／revoke | 已落地（`ledgers/sharing.api.test.ts`、`portfolio-books/sharing.api.test.ts`） |

指令：`npx yarn test:workers`。CI：全數 `*.api.test.ts` 已隨 `test:harness` 跑於 `push` (`main`) 與 `full` PR；`related` PR 觸及 `apps/web/functions/`、`apps/web/src/shared/sync/` 或 `apps/web/src/shared/sharing/`，以及每日夜間排程（UTC 19:00）／手動 `workflow_dispatch`，則由獨立 `verify-workers` job 執行 `yarn run test:workers`。

### Track B — Playwright 登入後路徑

**前置：** `webServer` = `db:e2e:reset && yarn dev:e2e`（使用獨立 `.wrangler/e2e-state` 與 `-b IS_TEST=1 -b REGISTER_MODE=open`）。**baseURL 必須是 wrangler `http://127.0.0.1:8788`**（Vite `:5173` 無 Functions，註冊會失敗）。`dev:e2e` 與日常 `yarn dev` 共用 `:5173`／`:8788` 且預設 `reuseExistingServer` 關閉（須設 `E2E_REUSE_SERVER=1` 才會沿用已啟動伺服器），故兩者勿同時執行。桌機套件 viewport ≥ 768；**M6** 另有窄 viewport（390×844）煙測。以唯一 email 註冊。

**Agent／手動注意：** 若為除錯另外開了背景 `yarn dev`，**E2E 跑完要關掉**（勿留著佔 `:8788`／`:5173`）；優先交給 Playwright `webServer` 管生命週期。見 [`.cursor/rules/e2e-cleanup.mdc`](../.cursor/rules/e2e-cleanup.mdc)。

| 波次 | 範圍 | 狀態 |
|------|------|------|
| **B0** | 重寫 `e2e/app.spec.ts`：註冊 → `/dashboard` tab；`/personal` 面板／月度統計；`/share`；chromium | ✅ |
| **B0b** | 窄 viewport（M6）：註冊 → 手機總覽；個人 segment／共享列表 | ✅ |
| **B1** | 登入失敗文案；登出回登入頁；Header 暱稱 | ✅ |
| **B2** | 記一筆支出 → 流水可見（月度統計已在 B0） | ✅ |
| **B-portfolio** | 共享→投資→建立投資簿→增資→資本流水；手機見「記一筆資本」 | ✅ |
| **B3**（可選加深） | 轉帳持久化；排程防重；離線樂觀寫入與重連同步（`e2e/b3-b4-retirement.spec.ts`） | ✅ |
| **B4**（可選加深） | 雙 context 共享帳本邀請與共編同步（`e2e/b3-b4-retirement.spec.ts`） | ✅ |
| **B-retirement** | `/retirement` 桌機＋`/more?tab=retirement` 手機煙測（`e2e/b3-b4-retirement.spec.ts`） | ✅ |

**不做（除非產品優先）：** 全瀏覽器矩陣必過 CI、視覺回歸、真實遠端 D1／生產 cookie。

### 執行順序紀錄

1. **B0**（最快露出現行回歸缺口）與 **A0＋A1** ✅
2. **A2 → A3 → A4**（API 契約） ✅
3. **B1 → B2 → B-portfolio**（UI 登入後路徑） ✅
4. **B3／B4／B-retirement**（轉帳／排程防重／離線同步／雙 context 邀請／退休規劃煙測） ✅

產品主線仍是 Phase 2 手機；本節為**工程加深**，可與手機平行、但不要擋住 Phase 2。

---

## 核心目錄目標（實務）

| 目錄 | 目標 |
|------|------|
| `src/shared/model/finance` helpers／projections／splits | ≥80% lines（已接近） |
| `src/shared/auth` + `syncOnWrite` | ≥70% |
| 全庫 `apps/web/src/` statements | **不設硬門檻** |

詳見 walkthrough／task；狀態庫設計見 [`store.md`](./store.md)。
