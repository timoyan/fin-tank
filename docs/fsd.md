# Feature-Sliced Design（FSD）與 Fallow 導讀

**對象：** 第一次接觸 FSD／Fallow、要在 fin-tank 加功能或改 UI 的人。  
**狀態：** 與程式碼同步（FSD Phase 0–6 已完成）。前端在 **`apps/web/`**；下文 `src/` 路徑皆相對該 package（完整路徑為 `apps/web/src/…`）。  
**Store 細節：** [store.md](./store.md)（含 [訂閱／selector 慣例](./store.md#61-訂閱selector-慣例)）  
**狀態架構評估：** [`specs/003-state-mgmt-assessment.md`](../specs/003-state-mgmt-assessment.md)（維持單一 store）  
**Selector 收窄清冊：** [`specs/004-finance-selector-conventions.md`](../specs/004-finance-selector-conventions.md)  
**Agent 短規則：** [`.agents/AGENTS.md`](../.agents/AGENTS.md)

**外部文件：**

- [FSD Overview](https://feature-sliced.design/docs/get-started/overview)
- [FSD 入門文章（DEV）](https://dev.to/nyaomaru/lets-learn-feature-sliced-design-fsd-15bb)
- [Fallow boundaries](https://docs.fallow.tools/analysis/boundaries)

**本機護欄：** `yarn fallow:boundaries`（設定 [`apps/web/.fallowrc.json`](../apps/web/.fallowrc.json)；已掛 `yarn test:harness`）

---

## 1. 為什麼用 FSD？

以前常見做法是「依領域資料夾堆元件」（例如 `features/ledgers`、`features/transactions`），久了會出現：

1. **同層互引**：報表 import 設定 drawer、流水 import 語音、設定 import 排程……邊界糊掉。
2. **不知該放哪**：新檔是「頁」還是「面板」還是「純函式」？
3. **改一處牽一片**：目錄名與依賴方向沒有強制規則。

FSD 用固定的**六層**回答「這檔屬於哪一層」，並規定：**依賴只能往下**（上層可 import 下層；下層不可 import 上層；**同層 slice 不可互引**）。

Fallow 則是靜態分析工具：在 CI／本機檢查你有沒有違反這些邊界。

```
┌─────────┐
│   app   │  啟動、全域組裝、登入閘道、生命週期 hook、路由殼
├─────────┤
│  pages  │  一個 URL ≈ 一頁（薄）
├─────────┤
│ widgets │  大塊組裝（把多個 feature／entity 拼起來）
├─────────┤
│features │  動詞：使用者「在做」什麼
├─────────┤
│entities │  名詞：領域型別／展示／薄包裝
├─────────┤
│ shared  │  基建：API、auth、單一 finance store、sync…
└─────────┘
         ↑ 依賴只能往下
```

---

## 2. 本專案硬約束（讀 FSD 前先記住）

| 規則 | 說明 |
|------|------|
| **單一 Zustand store** | `useFinanceStore` 在 `shared/model/finance/`；**不要**為 tank／ledger 各建一個 store |
| **別名** | `@/` → `src/`（見 `apps/web/tsconfig.app.json`／Vite alias；package 根為 `apps/web`） |
| **Public API** | 跨 slice 請 `import … from "@/features/manage-ledgers"`（該 slice 的 `index.ts`），避免深挖 `@/features/…/ui/Foo`（測試同 slice 內可用相對路徑） |
| **無 `processes` 層** | FSD 舊層已 deprecated，本專案不使用 |
| **無平行 mobile 樹** | 不建 `features/mobile/**`；窄螢幕差異在 `widgets`／`pages` 編排（Expo 原生 `apps/mobile` 已移除，手機端統一走 Web PWA / `MobileLayout`） |

---

## 3. 目前 `src/` 目錄樹

實際檔名可能隨功能增減；**層級與 slice 名稱**以此為準。

```
src/
├── app/                              # 應用入口與全域組裝
│   ├── main.tsx                      # index.html → /src/app/main.tsx
│   ├── App.tsx                       # 組裝：殼、路由、掛生命週期 hook
│   ├── useSessionBootstrap.ts        # 冷啟動 fetchMe、bind、登出、全域 401 失效處理與分頁重驗
│   ├── useClientSyncRhythm.ts        # 開機／寫入／可見／poll／WS／匯率
│   ├── useInviteAcceptOnLoad.ts      # ?invite=／?bookInvite=
│   ├── useOAuthAuthorizeReturn.ts    # 未登入 stash、登入後 consume
│   └── useUrlPageUiSync.ts           # 窄／寬螢幕 URL 對應
│
├── pages/                            # 路由頁（多半很薄）
│   ├── login/
│   │   ├── index.ts
│   │   └── ui/LoginPage.tsx
│   ├── dashboard/
│   │   ├── index.ts
│   │   └── ui/DashboardPage.tsx      # → 掛 dashboard-workspace widget
│   ├── personal/
│   │   ├── index.ts
│   │   └── ui/PersonalPage.tsx       # → 掛 personal-workspace widget
│   ├── share/
│   │   ├── index.ts
│   │   └── ui/SharePage.tsx          # → 掛 share-workspace widget
│   ├── schedule/
│   │   ├── index.ts
│   │   └── ui/SchedulePage.tsx       # → 掛 schedule-workspace widget
│   ├── retirement/
│   │   ├── index.ts
│   │   └── ui/RetirementPage.tsx     # → 掛 retirement-workspace widget
│   ├── settings/
│   │   ├── index.ts
│   │   └── ui/SettingsPage.tsx       # → 掛 settings-drawer SettingsPanel
│   └── more/
│       ├── index.ts
│       └── ui/MorePage.tsx           # → 手機「更多」分頁殼
│
├── widgets/                          # 大區塊組裝
│   ├── app-header/
│   ├── authenticated-shell/          # 桌機：Header + Outlet
│   ├── mobile-shell/                 # 手機：底欄 + Outlet（總覽／個人／共享／更多）
│   ├── dashboard-workspace/          # 總覽：淨資產三塊／本月結餘／記帳／近期流水／共享捷徑
│   ├── personal-workspace/           # 個人：桌機三欄（中欄貸款＋投資堆疊）／手機 segment
│   ├── share-workspace/              # 共享：帳本｜投資 tab；每子區掛 ShareListDetailShell
│   ├── schedule-workspace/           # 排程專頁
│   ├── retirement-workspace/         # 退休規劃專頁（桌機 /retirement；手機 /more?tab=retirement）
│   ├── more-workspace/               # 手機「更多」分頁容器（帳號｜排程｜退休｜設定｜匯率）
│   ├── settings-drawer/              # 設定面板（SettingsPanel，供桌機 /settings 與手機 /more?tab=settings 共用）
│   ├── month-report/                 # 月度統計覆蓋層組裝
│   ├── transaction-list/             # 流水列表 + 記帳／報表 drawer
│   └── tank-monthly-details/         # 水箱本月明細 dialog（`GET /api/transactions`）
│
├── features/                         # 動詞 slice（見 §5）
│   ├── add-transaction/
│   ├── manage-exchange-rates/
│   ├── manage-tank-types/
│   ├── manage-funding/               # 銀行／帳號／信用卡／其他資金
│   ├── manage-schedules/
│   ├── manage-registration-invites/
│   ├── manage-ledgers/               # ui/ + api/
│   ├── manage-loans/
│   ├── manage-portfolio-books/
│   ├── portfolio-actions/            # 個人持倉
│   ├── retirement-plan/              # 個人退休試算與養老規劃
│   ├── pay-bank-bill/
│   ├── month-report/
│
├── entities/                         # 名詞 public API
│   ├── tank/                         # TankSummary 等
│   ├── bank/
│   ├── transaction/
│   ├── category/                     # PersonalCategorySelect
│   ├── portfolio/
│   ├── schedule/
│   └── ledger/
│
├── shared/                           # 跨產品動詞的基建
│   ├── api/apiClient.ts
│   ├── auth/                         # authApi、sessionStore、purge…
│   ├── ledger/                       # ledgerMembership、receiptHelpers
│   ├── sharing/                      # 共享容器規則（kind／寫入矩陣／邀請路徑）；後端對應 `#fn/sharing`
│   ├── lib/                          # uiQuery、iosKeyboardViewportFix、pwa/
│   ├── model/finance/                # ★ 唯一 Zustand + persist
│   ├── sync/                         # runClientSync、syncOnWrite、syncScope、syncWhileVisible
│   └── ui/                           # AppSelect、ShareBooksPanelShell、ShareDetailHeaderShell、ShareListDetailShell、ShareMembersInvitesSkeleton…
│
├── assets/
├── test/setup.ts
└── index.css
```

每個 slice 的慣用形狀：

```
features/add-transaction/
├── index.ts                 ← 對外唯一入口（public API）
└── ui/
    └── TransactionDrawer.tsx

features/manage-ledgers/
├── index.ts
├── ui/                      ← 面板、表單
│   ├── LedgerBooksPanel.tsx
│   ├── LedgerBooksDrawer.tsx
│   ├── LedgerStatsReport.tsx ← 統計明細報表（合計卡／結算／依科目；抽屜／dialog 共用）
│   ├── LedgerExpenseForm.tsx
│   └── …
└── api/                     ← 該動詞專屬的 HTTP／瀏覽器 API
    ├── receiptApi.ts
    ├── ledgerInviteApi.ts
    └── …
```

---

## 4. 六層詳解（對照本專案）

### 4.1 `app` — 應用殼

**放什麼：** 啟動、Provider、登入與否、選「手機殼／桌機殼」、全域 sync 節奏。

**本專案：**

| 檔案 | 職責 |
|------|------|
| `app/main.tsx` | `QueryClient`、`BrowserRouter`、`NuqsAdapter`、`AppErrorBoundary`、掛 `App` |
| `app/App.tsx` | `fetchMe`、提供 `AppProvider`（定義於 `shared/model/appContext.tsx`，僅含 session／視口／同步控制）、`<Routes>`、`React.lazy` 手機／桌機殼層與 `matchMedia` 斷點分支 |

**可以 import：** `pages`、`widgets`、`features`、`entities`、`shared`。  
**不該：** 在 `app` 裡塞大段業務表單（應下沉到 feature）。

### 4.2 `pages` — 路由頁

**放什麼：** 「這個 URL 顯示什麼」；通常只組裝一個 widget 或一個大頁面元件。

| 路由 | slice | 說明 |
|------|--------|------|
| （未登入） | `pages/login` | 登入／註冊 |
| `/dashboard` | `pages/dashboard` | 薄包裝 → `widgets/dashboard-workspace` |
| `/personal` | `pages/personal` | 薄包裝 → `widgets/personal-workspace` |
| `/share` | `pages/share` | 薄包裝 → `widgets/share-workspace` |
| `/schedule` | `pages/schedule` | 薄包裝 → `widgets/schedule-workspace` |
| `/retirement` | `pages/retirement` | 薄包裝 → `widgets/retirement-workspace` |
| `/settings` | `pages/settings` | 薄包裝 → `SettingsPanel`（`widgets/settings-drawer`） |
| `/more` | `pages/more` | 手機「更多」工作區（`widgets/more-workspace`） |

**可以 import：** `widgets`、`features`、`entities`、`shared`、`app`（如 `useApp`）。

### 4.3 `widgets` — 組裝層（最容易寫錯，也最重要）

**放什麼：** 把**多個** feature／entity **排版、串起來**的大區塊。  
**不放：** 深層業務規則（應在 feature／shared model）。

| Widget | 組裝了誰（概念） |
|--------|------------------|
| `app-header` | 左側導覽 + `/settings` 連結 + 匯率抽屜 |
| `dashboard-workspace` | 總覽本體；`DashboardWorkspace` 組裝＋`useDashboardWorkspace`（淨資產三塊／本月結餘／記帳／近期流水／共享捷徑）＋`RecentTxList`。記帳抽屜由 `pages/dashboard` 在第一次按「記帳」時掛 `TransactionComposeHost` |
| `settings-drawer` | `SettingsPanel`（供桌機 `/settings` 與手機 `/more?tab=settings` 共用：`manage-funding`、`manage-tank-types`、`manage-registration-invites`、`change-password`、`manage-passkeys`、`manage-oauth-grants`、`force-local-resync`、關閉帳本） |
| `transaction-list` | 列表組裝 + `useTransactionListWorkspace`；lazy `add-transaction`／月報 drawer |
| `month-report` | 報表表格 feature + 記帳／設定 drawers |
| `personal-workspace` | `entities/tank`（TankSummary）+ `manage-loans` + `portfolio-actions` + `transaction-list` + 繳費 dialog |
| `share-workspace` | `manage-ledgers`＋`manage-portfolio-books` |
| `schedule-workspace` | `manage-schedules` |
| `retirement-workspace` | `retirement-plan` |
| `more-workspace` | `MoreLayout`（手機「更多」分頁容器） |
| `tank-monthly-details` | 水箱本月明細 dialog（`GET /api/transactions`；`@/widgets/tank-monthly-details`） |
| `mobile-shell` | 底欄 + Outlet |

### 4.4 `features` — 動詞

**命名：** 盡量用「使用者動作」：`add-…`、`manage-…`。

| Slice | 使用者在做什麼 |
|-------|----------------|
| `add-transaction` | 記／改一筆個人流水 |
| `manage-exchange-rates` | 看／關匯率表 |
| `manage-tank-types` | 管水箱類型與科目群組 |
| `manage-funding` | 管銀行、帳號、信用卡、其他水箱 |
| `manage-schedules` | 管排程 |
| `manage-registration-invites` | 產生註冊邀請碼 |
| `manage-ledgers` | 管共享帳本、記支出、成員、收據上傳；`useLedgerBooksDrawerState` 編排 inline 明細；`LedgerExpenseForm` 組裝＋`useLedgerExpenseFormState`／`buildLedgerExpenseSavePayload`／`useLedgerExpenseReceipts` |
| `month-report` | 月報表格、工具列、`useMonthReportWorkspace`、`MonthReportTabPanels` |
| `manage-portfolio-books` | 共享投資簿標的／資本／成員 |
| `portfolio-actions` | 個人投資持倉；`PersonalPortfolioPanel` 組裝＋`usePersonalPortfolioWorkspace`（列表／買賣／淨值同步） |
| `manage-loans` | 個人貸款（非水箱） |
| `retirement-plan` | 個人退休試算與養老規劃（資產池選取、外部資產、台灣三層年金、貸款還清釋放、里程碑事件與多桶投影） |
| `pay-bank-bill` | 繳銀行帳單（單一銀行可含多張信用卡，統一於銀行下付款；單卡 `payCreditCardBill` 僅留 store 相容／測試，不另建 feature UI） |
| `manage-passkeys` | 管理帳號 Passkey（新增生物辨識裝置、檢視與刪除）及登入頁一鍵 Passkey 登入按鈕 |
| `manage-oidc` | 管理 OpenID Connect 綁定（登入頁 OIDC 按鈕、設定頁綁定／解除綁定與 step-up 重新驗證） |
| `manage-sessions` | 管理登入工作階段與帳號安全（裝置清單／撤銷、安全活動紀錄、新增密碼、信箱變更） |
| `tank-monthly-details` | （已併入 widget；本月明細改 API，無獨立 feature slice） |

**可以 import：** `entities`、`shared`、`app`（context）。  
**不可以：** 另一個 `features/*`。

### 4.5 `entities` — 名詞

**放什麼：**

- 從 `shared/model/finance` **再匯出**該領域公開型別／helpers（`entities/*/index.ts`）
- 純展示小 UI（如 `entities/tank/ui/TankSummary`）

**不放：** Zustand `create()`、完整 CRUD 表單（那些是 feature）。

| Entity | 典型內容 |
|--------|----------|
| `tank` | Tank 型別、tankTypes helpers、`TankSummary` |
| `bank` | Bank 型別 re-export |
| `transaction` | Transaction、`ActiveCell`、`getMonthProjection` |
| `ledger` | Ledger 型別、再匯出 membership／receipt |
| `portfolio`／`category`／`schedule` | 對應領域 re-export |

**Entity 之間也不可互引**（`autoDiscover`）。若 `TankSummary` 需要持倉合計，應 import `@/shared/model/finance/portfolio`，而不是 `@/entities/portfolio`。

### 4.6 `shared` — 基建

**放什麼：** 與「記一筆／管帳本」無關、各層都會用的東西。

| 路徑 | 職責 |
|------|------|
| `shared/model/finance/` | **唯一** store、actions、persist、投影、排程引擎 |
| `shared/api/` | `ky` 客戶端 |
| `shared/auth/` | 登入 API、session bind、legacy purge |
| `shared/sync/` | 客戶端 sync 編排（`runClientSync`）、寫入後 sync、scope、可見時同步 |
| `shared/ledger/` | 權限／收據 meta **純函式**（供 sync 使用，避免 shared→entities） |
| `shared/lib/` | nuqs hooks、PWA、iOS keyboard |
| `shared/ui/` | 通用 UI（`AppSelect`、`RowOverflowMenu`、`panelControlStyles`、`panda/`；索引見 [`ui-kit.md`](./ui-kit.md)） |

**`shared` 的 `allow` 是空的**：它**不能** import `features`／`widgets`／`pages`。

Finance 目錄職責見 [store.md](./store.md)。

---

## 5. 依賴規則與 Fallow

### 5.1 允許的方向

| From | Allow |
|------|--------|
| `shared` | （無） |
| `entities` | `shared` |
| `features` | `shared`、`entities` |
| `widgets` | `features`、`entities`、`shared` |
| `pages` | `widgets`、`features`、`entities`、`shared` |
| `app` | `pages`、`widgets`、`features`、`entities`、`shared` |

設定檔： [`apps/web/.fallowrc.json`](../apps/web/.fallowrc.json)。

### 5.2 `autoDiscover` 是什麼？

```json
"features": {
  "patterns": ["src/features/**"],
  "autoDiscover": ["src/features"]
}
```

意思是：`src/features/` **底下每一個子資料夾**（`add-transaction`、`manage-ledgers`…）各自是一個 zone。  
同層 feature **不可**互引——組裝上移到 widget／page。

`entities` 同理（`tank` 不能 import `portfolio`）。

### 5.3 本機怎麼檢查？

```bash
yarn fallow:boundaries
```

看到 `boundary-violation`：多半是同層互引或下層 import 上層。  
修法優先順序：

1. 把「組裝」上移到 `widgets`／`pages`
2. 共用邏輯下沉到 `shared`（或 entity 只 re-export shared）
3. 用 render prop／slot 注入 UI，而不是 feature→feature import

---

## 6. Import 怎麼寫？

```ts
// ✅ 跨 slice：走 public API
import { LedgerBooksDrawer } from "@/features/manage-ledgers";
import { TankMonthlyDetailsDialog } from "@/widgets/tank-monthly-details";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { ActiveCell } from "@/entities/transaction";
import PersonalPage from "@/pages/personal";

// ✅ 同 slice 內部：相對路徑即可
import LedgerSplitEditor from "./LedgerSplitEditor";
import { uploadReceipt } from "../api/receiptApi";

// ❌ 避免（深路徑、繞過 index、舊路徑）
import X from "@/features/manage-ledgers/ui/LedgerBooksDrawer";
import { useFinanceStore } from "@/core/state/store"; // 已刪除
```

Alias：`@/` → `src/`。

---

## 7. 端到端例子（幫助建立直覺）

### 7.1 桌機：在個人頁記一筆

```
使用者開 /personal
  → app/App.tsx 選 AuthenticatedShell
  → pages/personal → widgets/personal-workspace
  → widgets/transaction-list（列表）
       ├─ features/add-transaction（TransactionDrawer）
       └─ widgets/month-report（月報 drawer）
  → 存檔：shared/model/finance（saveTransaction）
  → shared/sync（寫入後 debounce sync）
```

### 7.2 桌機：共享帳本記支出

```
/share
  → pages/share → widgets/share-workspace
       └─ features/manage-ledgers（BooksPanel + BooksDrawer + ExpenseForm）
  → 收據：manage-ledgers/api/receiptApi → R2
  → 狀態：shared/model/finance（saveLedgerExpense）
```

### 7.3 「名詞 vs 動詞 vs 組裝」怎麼分？

| 東西 | 層 | 為什麼 |
|------|-----|--------|
| `Ledger` 型別、`canEditLedger` | `entities/ledger` 或 `shared/ledger` | 名詞／純規則 |
| `LedgerExpenseForm` | `features/manage-ledgers` | 動詞：記共享支出（根檔組裝；state／payload／收據三模組） |
| 左列表＋右明細／手機鑽入 | `widgets/share-workspace` | 組裝 |
| `/share` 路由 | `pages/share` | 頁 |

---

## 8. 新增功能時的決策流程

1. **這是新 URL 嗎？** → 加／改 `pages/…`
2. **這是把多個既有能力排在一起嗎？** → `widgets/…`
3. **這是一個使用者動作（記、管、繳費）嗎？** → `features/<動詞>/`
4. **這是領域型別或純展示嗎？** → `entities/<名詞>/`
5. **各層都會用、無產品動詞嗎？** → `shared/…`
6. **會不會造成 feature↔feature？** → 組裝改放 widget；或下沉 shared
7. 跑 `yarn fallow:boundaries` 與相關 Vitest

**手機差異：** 優先在既有 widget 內用 `isMobile`／query 分支（見 [mobile-ui.md](./mobile-ui.md)），不要複製整棵 feature 樹。

---

## 9. 常見錯誤

| 錯誤 | 為什麼壞 | 正確做法 |
|------|----------|----------|
| `features/A` import `features/B` | 同層互引 | Widget 同時掛 A、B；或 slot |
| `shared` import `features` | 下層依賴上層 | 把型別／純函式留在 shared；UI 留在 feature |
| `entities/tank` import `entities/portfolio` | entity 互引 | 兩邊都從 `shared/model/finance` 取 |
| 在 `pages` 寫完整複雜表單 | 頁變肥、難測 | 表單進 feature；page 只組裝 |
| 為「投資水箱」新開 tank type | 產品／領域錯誤 | 個人持倉走 `portfolio-actions`；共編走 `manage-portfolio-books` |
| 拆多個 Zustand store | 違反本專案約束 | 擴充 `shared/model/finance` actions |

---

## 10. 與其他文件的關係

| 文件 | 用途 |
|------|------|
| 本檔 [`fsd.md`](./fsd.md) | **怎麼讀目錄、怎麼放新碼、Fallow 是什麼** |
| [codebase-health.md](./codebase-health.md) | 結構債路線（sharing 雙軌／App 殼；不是第二套 FSD） |
| [store.md](./store.md) | finance store 內部職責 |
| [requirements.md](./requirements.md) §2 | 產品目錄慣例表 |
| [mobile-ui.md](./mobile-ui.md) | 手機殼與窄螢幕規範 |
| [`.agents/AGENTS.md`](../.agents/AGENTS.md) | Agent 強制規則摘要 |

---

## 11. 快速指令

```bash
# 邊界（FSD／Fallow）
yarn fallow:boundaries

# 單元測試
yarn vitest run

# 型別
yarn tsc -p tsconfig.app.json --noEmit
```

入口：`index.html` → `src/app/main.tsx` → `src/app/App.tsx`。
