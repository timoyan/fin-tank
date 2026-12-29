# fin-tank 設計模式與技巧指南

**用途：** 查閱本專案實際採用的架構模式、同步／資料技巧、UI／測試慣例。  
**對象：** 新加入的維護者、想對齊現況再改 code 的人、學習「這專案怎麼想」的讀者。  
**原則：** 只寫**倉庫裡真的在用**的做法；細節以連結到作用中文件／程式為準，本文不取代 [`fsd.md`](./fsd.md)／[`store.md`](./store.md)。

---

## 怎麼讀

| 你想… | 先看 |
|-------|------|
| 目錄放哪、誰能 import 誰 | §1 + [`fsd.md`](./fsd.md) |
| 狀態怎麼寫、怎麼訂閱 | §2 + [`store.md`](./store.md) |
| 離線／多端怎麼合 | §3 |
| 水箱／投資／帳本語意 | §4 + [`.agents/AGENTS.md`](../.agents/AGENTS.md) |
| 表單／手機／URL | §5 + [`mobile-ui.md`](./mobile-ui.md) + [`ui-kit.md`](./ui-kit.md) |
| 測什麼、怎麼測 | §6 + [`testing.md`](./testing.md) |
| 新功能怎麼開工 | §7 + Spec Kit |

---

## 1. 架構與模組邊界

### 1.1 Feature-Sliced Design（FSD）

**是什麼：** 前端依依賴方向分層：`app` → `pages` → `widgets` → `features`（動詞）→ `entities`（名詞）→ `shared`。

**本專案怎麼用：**

- 同層 slice **不可互引**；要共用就上移到 widgets／pages，或下沉到 entities／shared。
- Feature 對外只走 `index.ts` public API。
- 護欄：`yarn fallow:boundaries`（Fallow）。

**為何：** 避免「什麼都能互相 import」變成隱性大泥球。

**深入：** [`fsd.md`](./fsd.md)

### 1.2 路徑別名（Path Alias）

| Alias | 指向 | 場景 |
|-------|------|------|
| `@/` | `apps/web/src/`（package-local `src/`） | SPA／Vitest |
| `#fn/` | `apps/web/functions/lib/` | Pages Functions（`apps/web/package.json` `imports`） |

**技巧：** 不要用深層 `../../../`；SPA **不可** import `#fn/*`（前後端邊界）。

### 1.3 Public Barrel／公開入口

**模式：** 穩定 import 面集中在 barrel（例如 `shared/model/finance/store.ts`、各 feature `index.ts`）。

**技巧：** 內部可拆檔；對外路徑盡量不變（002 拆分採「再匯出相容」）。

### 1.4 Adaptive Shell（自適應殼）

**模式：** 同一套領域 UI，入口依斷點選殼：

- ≥ 768px：桌機 Header + 三工作區路由
- &lt; 768px：`MobileLayout` 底部分頁

**刻意不做：** `features/desktop`／`features/mobile` 兩套平行產品樹。

**錨點：** `src/app/App.tsx`、`src/widgets/mobile-shell/`

---

## 2. 狀態管理

### 2.1 單一真相來源（Single Source of Truth）

**模式：** 財務領域**恰好一個** Zustand store（`useFinanceStore`）。

**刻意不做：** 依 tank／ledger／portfolio 各開一個 store（評估見 [`specs/003-state-mgmt-assessment.md`](../specs/003-state-mgmt-assessment.md)）。

**理由（本專案）：** 跨域交易多（投資↔水箱、貸款扣款↔水箱）；多 store 要把不變式變成跨庫協調。

### 2.2 Store 粗拆模組（非多 store）

| 檔／目錄 | 角色 |
|----------|------|
| `financeStore.ts` | `create` + `persist` 掛載（薄） |
| `financeActions/*` | 依領域組裝 mutations |
| `projections.ts` 等 | **純函式**讀模型 |
| `*Engine.ts` | 排程／貸款等規則引擎 |
| `persistMerge.ts` | hydrate／schema 遷移 |
| `storeCompat.ts` | 測試／非 React façade |

**模式名近似：** Module pattern + Facade（compat）+ Composition（`createFinanceActions`）。

**深入：** [`store.md`](./store.md)

### 2.3 樂觀更新（Optimistic UI）+ 寫入後同步

**流程：**

1. UI 呼叫 action → 立刻改本地 array（含 `updated_at`）
2. `persist` 寫 LocalStorage
3. `requestSyncOnWrite` debounce → `triggerSync` → `runClientSync` pull/push

**技巧：** Store **不發 HTTP**；網路在 `shared/sync`／feature `api/*`。

### 2.4 窄 Selector／訂閱慣例

**模式：**

- 只訂閱畫面真用到的欄位 + `useShallow`
- **資料與 action 分開訂閱**
- 禁止為了 `as SystemState` 一次訂閱近整包狀態

**清冊／範例：** [`specs/004-finance-selector-conventions.md`](../specs/004-finance-selector-conventions.md)；規則正文 [`store.md` §6.1](./store.md)

### 2.5 投影／讀模型（Derived Read Model）

**模式：** 餘額、月報、淨資產等**不存客戶端權威數字**；要嘛本機投影，要嘛讀 `/api/stats/*` 伺服端彙總。

**例子：** `getTanksWithBalances`（帳戶列水位）、`getMonthProjection`／`GET /api/stats/year`（月報）、`GET /api/stats/net-worth`（總覽／水箱合計；本機 `getPersonalNetWorthTwd` 僅測試）。

**為何：** Ledger-first——流水是事實；UI 合計在 slim-sync 後以伺服端讀模型為準（見 ADR 092／095／097）。

---

## 3. 同步、離線與遠端

### 3.1 Remote Truth + Local Cache

| 層 | 角色 |
|----|------|
| Cloudflare D1 | 遠端真相（多端） |
| LocalStorage（Zustand persist） | 離線快取／啟動 hydrate |

### 3.2 Last-Write-Wins（LWW）

**模式：** 以實體 `id` + `updated_at` 較新者勝。

- 客戶端：`mergeServerData`
- 伺服端：SQL `ON CONFLICT … WHERE excluded.updated_at > …`

### 3.3 Soft Delete

**模式：** 刪除多為 `is_deleted: 1`（保留列以便同步／歷史），列表過濾未刪除。

### 3.4 Sync Scope

**模式：** 同步範圍 `personal`｜`ledgers`｜`all`。

**技巧：** `scope=ledgers` **不推進** `last_sync_time`，避免吃掉尚未 push 的個人 dirty。

**錨點：** `src/shared/sync/syncScope.ts`、`runClientSync.ts`

### 3.5 Dirty Signal ≠ Full Push Channel

**模式（共享帳本 WS）：** WebSocket 只通知「髒了」→ 客戶端再走既有 sync pull；不另開平行寫入通道。

### 3.6 Debounce／可見性觸發

| 觸發 | 典型 scope |
|------|------------|
| 寫入後 debounce | `all` |
| focus／可見 | `personal`（WS 健康時跳過；斷線仍拉） |
| 條件 poll（WS 斷線）／進 `/share` heal | `ledgers` |
| WS 健康 | 無 timed shared poll；`/share` focus／re-entry 不打 ledgers sync（heal 仍 once／login）；寫入 sync **skipPull**（僅 POST outbound） |
| WS dirty（連線） | 直接 invalidate：共享 `ledgers`／`portfolio`；個人 domains（`personal_dirty`） |

**錨點：** `syncOnWrite.ts`、`syncWhileVisible.ts`、`App.tsx`

---

## 4. 領域建模技巧

### 4.1 Ledger-First（流水優先）

**模式：** 水箱餘額由影響水位的交易投影；不是手改 balance 當真相（同步欄位另當別論）。

### 4.2 類型驅動行為（Tank Type Definition）

**模式：** 水箱行為來自可同步的 `TankTypeDefinition`（asset／liability、能否投資、能否還款），不是寫死 enum 業務分支滿天飛。

### 4.3 邊界清晰的產品概念

| 概念 | 關鍵不變式 |
|------|------------|
| 個人投資 | 買賣**扣**可投資水箱 |
| 共享投資簿 | **不扣**個人水箱 |
| 共享帳本 | 期間不進個人總帳；**不做 L3 結算進水箱** |
| 個人貸款 | 非水箱負債；自動扣款自 `debit_from_date` 起不回溯 |

**反模式：** 發明「投資水箱」混進水位模型。

### 4.4 決定性／冪等 ID（Idempotent Catch-up）

**模式：** 排程補登用決定性交易 id（如 `schedtx-{ruleId}-{date}`），重跑不會重複入帳。

**類似：** 貸款扣款 id 亦採可重跑設計（見 `loanEngine.ts`）。

### 4.5 Engine + Deps Injection

**模式：** `scheduleEngine`／`loanEngine` 接受 `getState`／`saveTransaction` 等 deps，而不是直接耦合 React。

**好處：** 單元測試與 sync catch-up 可共用同一套規則。

### 4.6 Schema 遷移在 Persist Merge

**模式：** 舊 LocalStorage 資料在 `persistMerge` 補欄、v0→v1 科目遷移、舊 type 正規化——啟動時一次對齊，而不是讓 UI 到處 if-legacy。

---

## 5. UI／前端技巧

### 5.1 URL 作為 UI 狀態（nuqs）

**模型：**

- **path（不含 query）＝ page／工作區**（`/dashboard`、`/personal`、`/share`、`/schedule`）
- **query＝該 page 的 UI 狀態**（外加全域殼層 `drawer`／`settingsTab`）
- **非法 page 綁定鍵**：留在當前 path，以 `replace` **清除**（**不**因髒 query 換 page）
- **正規化**：僅在鍵已屬於當前 page 時補齊（例如 `/share?book=` → 補 `shareTab=portfolio`）

**正規深連例（共享投資簿）：** `/share?shareTab=portfolio&book=<id>`  
（`/dashboard?shareTab&book` 會留在總覽並清掉共享鍵，不會自動進共享。）

**正規深連例（個人流水修正）：** `/personal?tx=<transaction_id>`（開記帳抽屜；`?tx=` 在其他 path 會 `replace` 至 `/personal`）  
**入口：** 總覽本月流水摘要連結、流水列表點編輯。規格 [`specs/128-tx-deeplink.md`](../specs/128-tx-deeplink.md)。

**錨點：** `src/shared/lib/uiQuery.ts`、`src/shared/lib/urlPageUi.ts`、`src/app/useUrlPageUiSync.ts`  
**完整矩陣：** [`specs/005-fix-share-deeplink.md`](../specs/005-fix-share-deeplink.md)

### 5.2 Portal Overlay

**模式：** Drawer／Dialog 常用 `createPortal(..., document.body)`，避開父層 overflow／z-index 陷阱。

### 5.3 統一選擇器元件

**模式：** 下拉統一 `AppSelect`（Ark UI），高度對齊 `--ft-control-h`（見 mobile-ui）。

### 5.3b UI kit／theme 複用

**模式：** 做 UI 前先查 [`ui-kit.md`](./ui-kit.md)；按鈕／輸入／列操作／面板走既有 class，跨 feature 元件下沉 `shared/ui`。Agent 規則：[`.cursor/rules/ui-reuse.mdc`](../.cursor/rules/ui-reuse.mdc)。

**不是 Tailwind：** 專案沒裝 Tailwind。`hidden md:flex` 是 `index.css` 手寫的封閉集合（另有 `.md:block`／`.md:hidden`）。新 layout 用具名 class、inline grid，或 Panda `css()`，不要寫 `md:grid`／`flex-col`。憲法 **VI**。

### 5.3c Partial loading 高度穩定

**模式：** 有上一筆資料時**不要**把 body 換成單行「載入…」（會矮一下再撐開）；保留內容＋`aria-busy`／略降透明度（`partialLoadBusyStyle`）。冷啟動用固定高度 `PartialLoadBars`。無限捲動只在底部加「載入中…」。延遲 400ms 亮 loading（`usePersonalGetQuery`）保留。

**錨點：** `src/shared/ui/partialLoad.tsx`

### 5.4 精準金額

**模式：** 金額運算用 `currency.js`，避免浮點誤差直接進帳。

### 5.5 信任邊界驗證（Valibot）

**模式：** 對「外來 JSON」（auth body、ledger splits、sync change row）做 runtime schema；領域規則仍是純函式。

**技巧：** SPA 與 Workers **各有一份** schema（不能共用 `#fn`）。

**規格：** [`specs/001-runtime-schema-valibot.md`](../specs/001-runtime-schema-valibot.md)

### 5.6 Feature 專屬 API vs 全域 Sync

| 種類 | 例子 | 注意 |
|------|------|------|
| 全域 sync | `/api/sync` | 財務實體批量調和 |
| Feature HTTP | 邀請、收據、基金淨值 | 結果合併回同一 store；不得另開第二套財務真相 |

**邊界圖／評估：** [`specs/003-state-mgmt-assessment.md`](../specs/003-state-mgmt-assessment.md)

### 5.7 React Query 與讀模型

**現況：** `useMutation` 包 `runClientSync`；個人／共享列表與統計走 `useQuery`＋LWW overlay（P0–P4／105–114 已落地）；WS dirty → 直接 invalidate。細節見 [`react-query-read-model.md`](./react-query-read-model.md)。

**Cache-first：** `QueryClient`（`app/main.tsx`）`staleTime: Infinity`，關閉 `refetchOnWindowFocus`／`refetchOnReconnect`。切頁不重拉；重抓靠 sync settle 的 `invalidateQueries`（寫入、斷線 focus／online／boot sync）、以及 WS dirty 的直接 `applySyncInvalidate`（109／110）。WS 健康時不做 timed shared poll，也不做 `/share` focus／re-entry ledgers sync（111；仍保留 once-per-login heal）；寫入／personal focus 也不再為餵讀打 sync GET（112 skipPull／skip focus）。冷啟動以 `personalReadsGate` 擋住「掛載 GET + boot invalidate」雙打；設定 drawer 關閉時不 mount 帳戶 tab。匯率另用 `refetchInterval`。

**Key family 與 invalidate（102／103／113／114）：** `queryKeys.personal.*` 與 `queryKeys.shared.*` 是兩個獨立根鍵——`shared` **不**掛在 `["personal"]` 之下。Sync pull（P4）回傳 `invalidate: SyncInvalidateDomain[]`，可選附帶 `versions`（domain→high-water；客戶端可 echo 以略過未推進 domain，114）；`data` 只帶非空 entity 陣列（113，可 `{}`）。settle 時若 list 非空則 map 到對應 key 前綴，否則回退 scope 根鍵（`personal`／`all` → `["personal"]`，`ledgers`／`all` → `["shared"]`）。每個 session 的第一次 settle 只開 gate、不 invalidate（`enabled` 轉真本身就會抓一次）。

**Catalog overlay（100／102）：** 伺服器列是底，store 陣列只當樂觀 overlay——`mergeLwwRows(server, store)` 沿用 `mergeServer.ts` 的比較（`server.updated_at > local.updated_at` 才覆蓋，平手留本機）。hook 的 `enabled` 綁登入狀態（`useOptionalAppUser()`／`useSharedReadsEnabled(user != null)`），登出不發請求。容器範圍的讀（某帳本的 expenses／科目、某投資簿的資本明細）**先把 store 陣列篩到該容器再 merge**，否則會把別的容器的列摻回來。

**目標：** 專用 GET＝讀取真相；TanStack Query＝快取與（invalidate 後的）refetch；sync pull 以 `invalidate` domain＋殘餘 merge（members／templates／invest txs）為主，不再推 P0–P3 已覆蓋的大包實體。寫入仍樂觀寫 store → push → invalidate。

**規劃全文：** [`react-query-read-model.md`](./react-query-read-model.md)（P0–P4＋109–114 已落地）。

**邊界：** Feature HTTP 與 sync 不得另開第二套財務真相（見 §5.6）。

---

## 6. 後端與平台技巧

### 6.1 Pages Functions + D1

**模式：** API 在 `functions/api/*`；可測純邏輯在 `functions/lib/*`，經 `#fn/` 引入。

### 6.2 Sync 編排與 Push 分域

**模式：** `functions/api/sync.ts` 薄編排；實體寫入在 `functions/lib/syncPush/*`（002 拆分後）。

### 6.3 權限純函式

**模式：** 帳本可否編輯等放 `shared/ledger`／`functions/lib` 純函式，前後端語意對齊、可單測。

### 6.4 PWA／發佈後空白防禦

**模式：** SW NetworkFirst、HTML no-cache、腳本 404 時清 SW 自動重整（`staleAssetRecovery`）。

**見：** [`mobile-ui.md`](./mobile-ui.md) §1

---

## 7. 測試與品質技巧

### 7.1 測試金字塔（本專案版）

| 層 | 工具 | 測什麼 |
|----|------|--------|
| 單元 | Vitest | 投影、權限、排程、merge、純 helper |
| API | `*.api.test.ts` + D1 proxy | Workers 契約 |
| RTL | 精選煙測 | 不 mount 整棵 `App` |
| E2E | Playwright | 登入／記帳／同步等快樂路徑 |

**KPI：** 不追求整庫 statements %；盯核心邏輯與 CI 全綠。

### 7.2 Colocated Tests

**模式：** `foo.ts` 旁 `foo.test.ts`，不另建巨大 `__tests__` 樹。

### 7.3 行為等價重構

**模式：** 拆檔／收窄 selector 時以測試＋快樂路徑證明語意不變（002／004）。

**深入：** [`testing.md`](./testing.md)

---

## 8. 流程與文件模式

### 8.1 Spec Kit（規格驅動交付）

**流程：** `/speckit-specify` → clarify → plan → tasks → analyze → implement → review-code → converge  

Clarify 有待答／Outstanding 就停下來確認，再 plan；analyze 有 CRITICAL／HIGH／MEDIUM 就停下來確認，僅 LOW 或零發現則立刻 implement。implement 之後停在 review-code：對得上 Scope 且活著的 `agent-roles` 就派工（checker → reviewer → 有 Blocking 才 implementer）；沒有活著的 pane 就自己套用 role 檔，不要自動開 pane。見 [`.cursor/rules/speckit-pipeline.mdc`](../.cursor/rules/speckit-pipeline.mdc)。  

**產物：** 只在 `specs/<feature>/`；**禁止**新開 `docs/plans/`。

### 8.2 Constitution Check

**模式：** 每個 plan 對照 [`.specify/memory/constitution.md`](../.specify/memory/constitution.md) 閘門（FSD、單一 store、領域不變式、測試、平台真相）。

### 8.3 Changelog Discipline

**模式：** 進 `main` 的 commit 必記 [`CHANGELOG.md`](../CHANGELOG.md)（含短 SHA 連結）。中文 markdown 用編輯工具改，避免 PowerShell 預設編碼亂碼。

### 8.4 文件分層

| 層 | 位置 |
|----|------|
| 治理短原則 | `.specify/memory/constitution.md` |
| 日常強制 | `.agents/AGENTS.md`、`.cursor/rules/` |
| 作用中長文 | `docs/*`（本檔屬此） |
| Feature 規格 | `specs/*` |
| 架構決策 | `docs/adr/*` |

---

## 9. 刻意避開的做法（Anti-patterns）

| 避開 | 改用 |
|------|------|
| 多個財務 Zustand store | 單一 store + 粗拆模組／窄 selector |
| `@/core/*` 或跨層亂 import | FSD + `@/`／`#fn/` |
| Store 直接打 HTTP | `shared/sync`／feature `api` |
| 手改 balance 當權威 | 流水投影 |
| 「投資水箱」 | 個人持倉／共享投資簿 |
| L3 結算進個人總帳 | 共享帳本維持獨立（產品範圍外） |
| 為覆蓋率硬測巨型 layout | 純邏輯測 + 精選 RTL + E2E |
| 新功能寫進 `docs/plans/` | Spec Kit `specs/` |

---

## 10. 速查：模式 → 程式錨點

| 模式 | 主要錨點 |
|------|----------|
| FSD 分層 | `src/{app,pages,widgets,features,entities,shared}/` |
| 單一 store | `src/shared/model/finance/financeStore.ts` |
| Actions 組裝 | `src/shared/model/finance/financeActions.ts` |
| 投影 | `src/shared/model/finance/projections.ts` |
| 客戶端 sync | `src/shared/sync/runClientSync.ts` |
| 寫入 debounce | `src/shared/sync/syncOnWrite.ts` |
| 伺服端 sync | `functions/api/sync.ts`、`functions/lib/syncPush/` |
| URL UI | `apps/web/src/shared/lib/uiQuery.ts`、`urlPageUi.ts`；矩陣 [`specs/005-fix-share-deeplink.md`](../specs/005-fix-share-deeplink.md) |
| Valibot | `src/shared/validation/`、`functions/lib` 對應 schema |
| 排程冪等 | `src/shared/model/finance/scheduleEngine.ts` |
| 貸款引擎 | `src/shared/model/finance/loanEngine.ts` |

---

## 11. 相關文件

- [`fsd.md`](./fsd.md) — FSD／Fallow  
- [`store.md`](./store.md) — store 檔案地圖與 selector 慣例  
- [`testing.md`](./testing.md) — 測試策略  
- [`mobile-ui.md`](./mobile-ui.md) — 窄螢幕規範  
- [`requirements.md`](./requirements.md) — 產品需求  
- [`specs/003-state-mgmt-assessment.md`](../specs/003-state-mgmt-assessment.md) — 為何維持單一 store  
- [`specs/004-finance-selector-conventions.md`](../specs/004-finance-selector-conventions.md) — selector 收窄清冊  
- [`.agents/AGENTS.md`](../.agents/AGENTS.md) — Agent 日常強制規則  

若某模式已改但本檔未更新，請以程式與上述作用中文件為準，並順手修本頁。
