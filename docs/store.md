# Store 設計說明（`apps/web/src/shared/model/finance/`）

本文說明 fin-tank 本地狀態庫的分層、檔案職責與擴充原則。  
實作採用 **Zustand + persist**；LocalStorage 為離線快取，遠端真相來源為 D1。  
（FSD：finance 在 `apps/web/src/shared/model/finance/`（`@/shared/model/finance`）；領域公開型別／helpers 也可自 `@/entities/*` 取用。目錄導讀見 [fsd.md](./fsd.md)。）

**狀態架構評估（2026-08-08）**：結論為維持單一 finance store＋增量整理（不採多真相來源）；見 [`specs/003-state-mgmt-assessment.md`](../specs/003-state-mgmt-assessment.md)。

**讀模型（現況）：** 列表／統計／catalog／shared 走專用 GET＋TanStack Query；本 store＝寫入緩衝／LWW overlay（`mergeLwwRows`）。見 [`react-query-read-model.md`](./react-query-read-model.md)。

---

## 1. 設計目標

| 目標 | 做法 |
|------|------|
| UI 可樂觀更新 | React 透過 `useFinanceStore(selector)` 讀寫 |
| 離線可用 | `persist` 寫入 `localStorage`（key: `fin_tank_state:<userId>`；登入前為 pending） |
| 可測試／可遷移 | 純函式投影與 merge 獨立於 React；相容 façade 供 Vitest |
| 可維護 | **粗拆模組**，避免單一 god-file；不採細碎 Zustand slices |

**Ledger-first**：資產／負債水位與試算表由 `transactions` 投影而來；個人投資持倉為 `instruments`／`positions`（買賣扣水箱）；共享投資簿為 `portfolio_*`（不扣水箱）；個人貸款為獨立 `loans`／`loan_rate_periods`（自動扣款自 `debit_from_date` 起不回溯）；總覽淨資產＝水箱資產＋個人持倉市值＋本人在**未關閉**共享投資簿的資本帳戶持有，不扣負債與貸款餘額。

---

## 2. 檔案地圖

```
src/shared/model/finance/
├── store.ts            # 對外 barrel（建議只從這裡或 @/entities/* import）
├── financeStore.ts     # Zustand create + persist 掛載
├── financeActions.ts   # 薄 compose：`createFinanceActions` 組裝各領域
├── financeActions/     # 領域拆分：types、personalTx、ledgers、tanksAndTypes、
│                       # personalPortfolio、loans、portfolioBooks、billPayments、
│                       # retirement、mergeServer、helpers
├── persistMerge.ts     # 初始狀態、persist merge／schema 遷移
├── fundingKinds.ts     # Bank／FundingLocation 正規化（含舊 statement_* 欄位相容）
├── fundingBalances.ts  # 資金位置水位投影
├── creditCardBill.ts   # 繳卡費拆分（帳單額 vs 已記欠款）
├── billPaymentStats.ts # 月報繳費統計
├── projections.ts      # 純函式：匯率、水位、月投影
├── storeCompat.ts      # 非 React／測試用 `store` 物件
├── tankTypes.ts        # 動態類型實體、預設、行為 helpers、舊 type 正規化
├── portfolio.ts        # 持倉 view、市值、交易 kind 過濾規則
├── portfolioBooks.ts   # 共享投資簿持倉／依人資本（lifetime＋按年滾本金）投影
├── scheduleNormalize.ts # 排程 snake_case／舊欄位正規化
├── scheduleEngine.ts    # 發生日列舉、冪等補登
├── loanEngine.ts        # 貸款攤還／自動扣款（自 debit_from_date）
├── categoryStats.ts     # 「系統」群組科目排除月度統計
├── types.ts            # SystemState 與領域型別
├── store.test.ts       # 行為測試（多用 compat `store`）
├── scheduleEngine.test.ts
├── mock_data.json      # 開發 harness 用；App 不再自動灌入
```

同步編排（非 finance 目錄）：`apps/web/src/shared/sync/runClientSync.ts`（客戶端 pull／push）；伺服端 `apps/web/functions/lib/syncPush/*`（由 `apps/web/functions/api/sync.ts` 編排）。過大模組拆分規格見 [`specs/002-split-oversized-modules.md`](../specs/002-split-oversized-modules.md)。

多租戶相關（非 finance 目錄）：`apps/web/src/shared/auth/`、`apps/web/src/pages/login/ui/LoginPage.tsx`；後端 `apps/web/functions/lib/auth.ts`、`apps/web/functions/api/auth/*`。

### 2.1 各檔職責

| 檔案 | 職責 | 不宜放入 |
|------|------|----------|
| **`store.ts`** | 重新匯出公開 API，穩定 import 路徑 | 業務邏輯 |
| **`financeStore.ts`** | `create()` + `persist({ name, merge })`，組裝 initial + actions | CRUD 細節、投影公式 |
| **`financeActions.ts`** | 薄 compose：`createFinanceActions` 組裝 `financeActions/*` | DOM、HTTP、D1 |
| **`financeActions/*`** | 依領域拆分的 mutating actions（tx／ledger／portfolio／loan／bill／retirement／merge…） | 第二個 Zustand store |
| **`fundingKinds.ts`** | 銀行／資金位置正規化（銀行僅名稱＋出帳日） | 對帳單解析欄（已拆除） |
| **`persistMerge.ts`** | `DEFAULT_STATE` / `INITIAL_STATE`；hydrate 補欄位、v0→v1 科目遷移 | UI、同步網路 |
| **`projections.ts`** | `toTWD`、`getTanksWithBalances`、`getMonthProjection` | 副作用、`set` |
| **`storeCompat.ts`** | `{ getState, saveTransaction, … }` 包裝 `useFinanceStore.getState()` | 新功能主要路徑 |
| **`portfolio.ts`** | `affectsMonthProjection` / `affectsTankBalance`、持倉檢視與合計 | Zustand store 本體 |
| **`tankTypes.ts`** | 動態類型定義、預設注入、行為解析 helpers | UI |
| **`scheduleNormalize.ts`** | 排程欄位正規化（含 D1 `day_of_month`） | 執行補登 |
| **`scheduleEngine.ts`** | `enumerateOccurrences`、`runDueSchedules`、決定性交易 id | HTTP、UI |
| **`types.ts`** | `TankTypeDefinition`、`Tank.type`（類型 id）、`Transaction`、`ScheduleRule`、`SystemState`… | runtime 邏輯 |

### 2.2 依賴方向（避免循環）

```mermaid
flowchart TD
  UI["UI / App sync"] --> barrel["store.ts barrel"]
  barrel --> FS["financeStore.ts"]
  barrel --> proj["projections.ts"]
  barrel --> compat["storeCompat.ts"]
  FS --> actions["financeActions.ts"]
  FS --> merge["persistMerge.ts"]
  compat --> FS
  compat --> proj
  merge --> port["portfolio.ts"]
  actions --> types["types.ts"]
  proj --> port
  port --> types
```

- `storeCompat` 只依賴 `financeStore`，**不**反過來被 `financeStore` import。  
- UI／測試優先：`import { useFinanceStore, getMonthProjection, store } from "@/shared/model/finance/store"`。

---

## 3. 執行時資料流

### 3.1 本地寫入

1. 元件呼叫 action（例如 `saveTransaction`、`buyPosition`）。  
2. `financeActions` 更新 array（並寫 `updated_at`；刪除多為 `is_deleted: 1`）。  
3. Zustand 通知訂閱者；`persist` 非同步寫入 LocalStorage。  
4. `App` 的 sync mutation 可將本地變更 push 到 `/api/sync`。

### 3.2 啟動 hydrate

1. `persist` 讀取 LocalStorage。  
2. `mergePersistedState`：補齊缺欄、舊 schema（v0→v1 科目）遷移。
3. 與 `INITIAL_STATE`（含 mock）合併後成為 store 內容。

### 3.3 遠端合併

- `mergeServerData(serverData, serverTimestamp)`：各實體 list 以 **id + LWW（`updated_at` 較新者勝）** 合併，並更新 `last_sync_time`。  
- **現行同步編排**（`App.tsx`）：
  - **Boot／online／手動／寫入 debounce**：`scope=all`
  - **Focus／可見 debounce**：`scope=personal`（含排程 catch-up）
  - **Shared poll**：WS 健康時關閉；斷線且有共編需求時才 `scope=ledgers`
  - **進入 `/share`**：WS 健康時 once-per-login heal；否則立刻 `scope=ledgers`
  - API：`GET`／`POST` `/api/sync?since=&scope=personal|ledgers|all`（預設 `all`）；GET 以 `invalidate[]`／watermark 為主
  - **`scope=ledgers` 不推進 `last_sync_time`**；helpers 見 [`syncScope.ts`](../apps/web/src/shared/sync/syncScope.ts)
  - store 不直接發 HTTP；`mergeServerData`／`updateRates`／hydrate／pull-only 路徑不呼叫 `requestSyncOnWrite`。
  - **WS（P1–P4＋109–111）**：登入一條連線；dirty → 直接 RQ invalidate；斷線仍 sync fallback。見 [react-query-read-model.md](./react-query-read-model.md)。
- **UI**：同步狀態在 [`AppHeader`](../apps/web/src/widgets/app-header/ui/AppHeader.tsx)；點擊手動 `triggerSync("all")`。**強制清除本機並重新下載**在管理設定「資料」分頁（`ForceLocalResyncSection`）。
- Workers `POST /api/sync` 權限決策在 [`syncHelpers.ts`](../apps/web/functions/lib/syncHelpers.ts)；`scope` 見 [`syncScope.ts`](../apps/web/functions/lib/syncScope.ts)。

---

## 4. 領域規則（與投影）

細節與產品共識亦見 `.agents/AGENTS.md`（Tank vs Portfolio）。

| 概念 | 說明 |
|------|------|
| **TankTypeDefinition** | 可同步的水箱類型：`classification`（asset／liability）、`can_payoff`、`can_use_for_investment`；預設 `cash`／`credit_card` |
| **Tank** | `type` 為類型 id；餘額由交易投影（舊 `asset`／`liability` hydrate 時對應預設類型） |
| **Instrument + Position** | 標的、數量、移動平均 `cost_basis`、手動 `last_price` |
| **轉帳** `dest_tank_id != null` | 資產搬家；**不進**試算表月投影 |
| **`kind: buy \| sell`** | 本金進出可投資類型水箱與持倉；**不進**月投影（手續費／配息／已實現另記；`buyPosition`／`sellPosition` 目前仍固定寫入 `TWD` 與 `exchange_rate: 1.0`，待後續對齊標的幣別） |
| **`kind: dividend`** | 配息收入進試算表與入帳水箱；沿用標的幣別（`TWD`／`USD`）並於寫入時鎖定 `exchange_rate`（可選配對 `drip-*` 再投資買入） |
| **`kind: realized`** | 已實現損益進試算表；**不算**進水箱餘額（避免與本金雙計） |
| **ScheduleRule** | `kind`: cash／transfer／invest_buy；`frequency` + 自訂 `intervalYears/Months/Weeks/Days`；`timezone`；應用內 `startDate` 為本地日曆日，D1 存 UTC ISO |
| **Ledger** | 共享帳本；`status: open \| closed`（舊 `settled`→`closed`）；`sharing_paused`／`sharing_paused_at`（Owner 暫停共編時成員仍可讀、僅 owner 可寫）；關閉後全員唯讀（可於共享帳本列表切換「已關閉帳本」檢視），owner 可於明細或設定 reopen |
| **LedgerCategory** | 每本帳本獨立科目（含 `ledger_id`）；建立帳本時種子預設名稱（含「撥入」） |
| **LedgerParticipant** | 未註冊分攤／結算對象（顯示名稱）；`id` 可出現在 `pay_splits`／`cost_shares` 的 `user_id`；軟刪後歷史列可保留 id |
| **LedgerExpense** | 共享流水；`entry_type`；`pay_splits`／`cost_shares`（實付／分攤；對象＝members ∪ participants）；`payer_user_id` 主實付快取；`receipts`（≤8，R2）＋相容 `receipt_url`；合計 `getLedgerTotals`；結算 `getLedgerSettlement`（僅有分攤的支出）；上傳受月額度／`RECEIPTS_ENABLED` 約束 |

| **淨資產 UI** | 總覽／財務水箱合計卡：`GET /api/stats/net-worth`（`useNetWorthQuery`）。公式仍＝水箱資產＋個人持倉市值＋本人未關閉共享簿持有（不含負債／貸款／已關閉共享簿）。本機 `getPersonalNetWorthTwd` 僅測試／非 UI。帳戶列水位仍讀物化 balance。 |

投影入口：

- 水位（帳戶列）→ `getTanksWithBalances(state)`（讀物化 `fundingLocations.balance`）  
- 淨資產合計 → `GET /api/stats/net-worth`（見 ADR 097）  
- 試算表格子 → `getMonthProjection(state, "YYYY.MM")`（內部用 `affectsMonthProjection`；略過「系統」群組科目）

---

## 5. 公開 API 速查

```ts
import {
  useFinanceStore,       // React hook
  getTanksWithBalances,  // 純函式
  getLedgerTotals,
  getLedgerSettlement,
  toTWD,
  store,                 // 測試／腳本
  type FinanceStore,
} from "@/shared/model/finance/store";
```

常用 actions（均在 `FinanceStore` 上）：  
`saveTransaction` / `deleteTransaction`、`transferBetweenTanks` / `payoffCreditCard`、  
科目與水箱 CRUD、`addTankType` / `updateTankType` / `deleteTankType`（使用中禁止刪除）、  
`upsertInstrument` / `setInstrumentPrice` / `buyPosition` / `sellPosition` / `recordDividend` / `deletePositionDividend` / `ensureDefaultDividendCategory`、  
`saveLedger` / `closeLedger` / `reopenLedger` / `saveLedgerExpense` / `saveLedgerCategory`、  
`replaceLedgerMembers` / `upsertLedgerMembers` / `replaceLedgerParticipants` / `upsertLedgerParticipants`、  
`updateRates`、`importState`、`mergeServerData`。

---

## 6. 擴充指南

| 你要做… | 改這裡 |
|---------|--------|
| 新的寫入行為（CRUD／持倉操作） | `financeActions.ts`（必要時扩展 `FinanceActions`） |
| 新的「由流水算出來」的數 | `projections.ts`（保持純函式） |
| 持倉計算規則／交易 kind 過濾 | `portfolio.ts` |
| 共享投資簿持倉／資本帳戶投影 | `portfolioBooks.ts`（`getBookPartyCapitalViews` lifetime；`getBookPartyCapitalYearViews` 按年滾本金） |
| LocalStorage 舊資料相容 | `persistMerge.ts` |
| 領域欄位 | `types.ts`（並同步 D1 `sql/schema*.sql`／sync API） |
| 新增第二個 Zustand store | **先不要**；同一 `FinanceStore` 擴充即可 |

**刻意不做的事**：依領域再切多個 Zustand store 或超細 slices（目前互相依賴多，粗拆成本較低）。  
狀態架構評估結論見 [`specs/003-state-mgmt-assessment.md`](../specs/003-state-mgmt-assessment.md)。Selector 收窄見 [`specs/004-finance-selector-conventions.md`](../specs/004-finance-selector-conventions.md)。

---

## 6.1 訂閱／selector 慣例

讀取 `useFinanceStore` 時遵守：

1. **只訂閱畫面／計算真正用到的欄位**；不要為了 `as SystemState` 方便一次選近整包狀態。
2. **物件／陣列 slice 用 `useShallow`**，避免引用變化造成無效重渲染。
3. **Action 與資料分開訂閱**：`useFinanceStore((s) => s.saveX)` 與資料 `useShallow` 分開；勿把穩定 action 塞進寬資料物件（除非刻意要跟資料同壽命）。
4. **禁止**無必要的「整包 SystemState」或把 schedules／portfolio／ledgers 等無關領域捆進同一 selector。
5. 若純函式（如 `getMonthProjection`）型別要 `SystemState`，傳入**最小欄位集合**並在呼叫處收窄型別／斷言，而不是為此加寬訂閱。

反例：總覽／月報為了投影一次訂閱 loans、portfolioCapitalEvents、last_sync_time 等未使用欄位。  
正例：流水列表資料 slice 與 `saveTransaction` 分離（見 `TransactionListPanel`）。

---

## 7. 測試

- `store.test.ts` 透過 compat `store.importState`／`store.getTanksWithBalances` 等驗證。  
- 相關純函式另有：`tankTypes.test.ts`、`portfolio.test.ts`、`ledgerSplits.test.ts`、`projections.ledger.test.ts`、`scheduleEngine.test.ts`、`scheduleTime.test.ts`。  
- 改 actions 或投影規則後請跑：`npx yarn test`（或 `yarn test --run`）；覆蓋率：`npx yarn test:coverage`。

---

## 8. 相關文件

- 產品／同步架構：[`requirements.md`](./requirements.md)  
- 任務清單：[`task.md`](./task.md)  
- 執行期 schema（Valibot v1）：[`specs/001-runtime-schema-valibot.md`](../specs/001-runtime-schema-valibot.md)  
- Agent 短規則：[`.agents/AGENTS.md`](../.agents/AGENTS.md)（State module layout、Tank vs Portfolio）
