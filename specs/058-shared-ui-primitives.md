# 058 shared-ui-primitives

Living spec for AI context. ADR: [docs/adr/058-shared-ui-primitives.md](../docs/adr/058-shared-ui-primitives.md)

## Overview & Requirements

收斂低／中風險共用原語：單一 `todayLocalYmd`、共用 `DateField`、`apiErr`／`errorMessage`／`newId`、portal `DialogShell`（z-token）、以及統一 `displayMoney` 遮罩。高風險 API／Members／Books 合併不在本 plan。技術路線：新原語進 `shared/`，既有呼叫端改 import；視覺遵守 constitution VI 與 `docs/ui-kit.md`。

| ID | Requirement |
|----|-------------|
| FR-001 | System MUST 只保留一個「本地今天 `YYYY-MM-DD`」來源；所有產品碼不得再維護平行複寫實作。 |
| FR-002 | System MUST 提供共用日期欄位原語（精簡顯示＋日曆圖示語意），供排程、流水篩選與範圍內其餘 date 表單使用。 |
| FR-003 | System MUST 將範圍內仍使用裸 `<input type="date">` 的產品表單遷移至該日期原語（保留既有 label／必填／aria）。 |
| FR-004 | System MUST 提供共用的 API／未知錯誤解析（後端 `error` 優先，否則 fallback），供 invite／participant／receipt 等現有重複實作改用。 |
| FR-005 | System MUST 提供共用的「未知錯誤 → 後備字串」輔助，供成員面板、邀請、OAuth 等 UI 的 `catch` 路徑改用。 |
| FR-006 | System MUST 提供共用的客戶端 `newId(prefix)`（穩定可預期格式），並讓範圍內 inline id 產生改用它；不得改變已存在於儲存／同步中的 id。 |
| FR-007 | System MUST 提供共用的置中對話框／portal 遮罩殼（含可選點遮罩關閉），供帳單、持倉、貸款、月明細等現有 `createPortal` 對話框改用。 |
| FR-008 | System MUST 讓該殼的層級使用既有 design token z 階（不得再硬編碼互斥的 50／2000 等字面層級混用）。 |
| FR-009 | System MUST 將金額隱私遮罩統一為單一顯示規則（顯示＝一般金額格式；隱藏＝幣別符號＋遮罩），範圍含 tank 摘要、貸款詳情、持倉詳情等現有平行 `maskMoney`／`displayMoney`。 |
| FR-010 | System MUST 更新 `docs/ui-kit.md` 登錄新原語與使用時機（本 feature 不強制更新 `docs/patterns.md`）。 |
| FR-011 | System MUST NOT 在本 feature 合併 ledger／portfolio 的 invite／participant API 工廠、`ensure*Synced` 泛型、或 Members／Books 整面板合併（高風險項另開 feature）。 |

**Success**: SC-001 產品碼中不再存在第二份「本地今天 `YYYY-MM-DD`」實作（僅單一來源被引用）。; SC-002 `contracts/call-site-inventory.md` §B 所列日期表單 100% 使用共用日期原語；目視無「有圖示／無圖示」混用。; SC-003 範圍內金額隱藏態遮罩格式一致（幣別符號＋遮罩）；貸款／持倉不再出現僅 `•••••` 的平行規則；持倉等可見態若需 signed／decimals，行為不倒退。; SC-004 範圍內置中對話框皆走共用殼；z 層級來自 token（含 `.drawer-overlay` 改用 `var(--ft-z-*)`），無互斥硬編碼層級混用。; SC-005 invite／participant／receipt 的錯誤解析改走共用路徑；成員／邀請／OAuth UI catch 使用共用後備訊息輔助。; SC-006 `docs/ui-kit.md` 可查到 DateField、DialogShell、金額遮罩、錯誤輔助的登錄列。; SC-007 相關單元測試與既有畫面回歸通過（日期預設、遮罩字串、錯誤 fallback）；無行為倒退於本 feature 範圍。

## Data Model

本 feature **不新增**持久化領域實體或 D1 表。以下為客戶端「顯示／輔助」概念模型。
## DateValue
| Field | Type | Rules |
|-------|------|--------|
| ymd | string | 本地曆日 `YYYY-MM-DD`；「今天」僅能由單一 `todayLocalYmd()` 產生 |
## MoneyDisplay
| Field | Type | Rules |
|-------|------|--------|
| amountsVisible | boolean | 來自既有偏好（如 `fin_tank_amounts_visible`） |
| amount | number | 數值金額 |
| currency | string \| null | 幣別碼；符號解析與 `formatMoney` 一致 |
| opts | `{ signed?: boolean; decimals?: boolean }`? | 僅可見態轉傳 `formatMoney`；隱藏態忽略 |
| output | string | visible → 格式化金額；hidden → `{symbol} •••••` |
## DialogLayer
| Field | Type | Rules |
|-------|------|--------|
| layer | enum | `overlay` \| `drawer` \| `dialog` \| `portal` → 對應 `--ft-z-*` |
| closeOnBackdrop | boolean | 預設 true；false 時點遮罩不關閉 |
| open | boolean | 由呼叫端控制；shell 不持有全域 dialog store |
## ErrorText
| Field | Type | Rules |
|-------|------|--------|
| err | unknown | API 或 throw 值 |
| fallback | string | 非空後備句 |
| message | string | HTTP JSON `error` 優先，否則 `Error.message`，否則 fallback |
## ClientId
| Field | Type | Rules |
|-------|------|--------|
| prefix | string | 呼叫端提供（如 `bank`、`loan`） |
| id | string | `` `${prefix}_${time36}_${rand}` ``；僅新產生；不回寫歷史列 |
## Relationships
- `DateField` 編輯 `DateValue.ymd`。
- `displayMoney` 純函式，不寫 store。
- `DialogShell` 為 UI 殼，內容仍由 feature 擁有。
- `apiErr`／`errorMessage` 產出 `ErrorText.message` 供 UI 顯示。

## API Contracts

### Call-site inventory: 058-shared-ui-primitives

遷移時以本表為 checklist（implement 階段勾選）。路徑相對於 `src/`。

## A. `todayLocalYmd` 本地複寫 → 改 import SSOT

| File | Action |
|------|--------|
| `features/manage-ledgers/ui/ledgerBooksDrawerStyles.ts` | 刪 export；呼叫端改 `@/shared/model/finance/scheduleTime` |
| `features/manage-ledgers/ui/ledgerExpenseFormHelpers.ts` | 同上 |
| `features/manage-portfolio-books/ui/portfolioBooksDrawerStyles.ts` | 同上 |
| `features/manage-portfolio-books/ui/portfolioCapitalStyles.ts` | 同上 |
| `widgets/transaction-list/ui/transactionListHelpers.tsx` | 刪函式；保留其他 helpers |

已正確使用者（勿再複寫）：`scheduleTime` 消費者、`entities/schedule` re-export。

## B. DateField（SC-002 範圍＝本表；須 100% 遷移）

| File | Action |
|------|--------|
| `features/manage-schedules/ui/ScheduleDateField.tsx` | 改 re-export shared 或刪除並改 import |
| `widgets/transaction-list/ui/transactionListHelpers.tsx` (`FilterDateField`) | 同上 |
| `features/manage-loans/ui/LoanCreateForm.tsx` | 裸 `type="date"` → `<DateField />` |
| `features/manage-loans/ui/LoanManagePanel.tsx` | 同上 |
| `features/manage-ledgers/ui/LedgerExpenseBasics.tsx` | 同上 |
| `features/manage-ledgers/ui/LedgerCreateLedgerForm.tsx` | 同上 |
| `features/manage-portfolio-books/ui/PortfolioInstrumentsPanel.tsx` | 同上 |
| `features/manage-portfolio-books/ui/PortfolioCapitalEntryForm.tsx` | 同上 |
| `features/pay-credit-card-bill/ui/CreditCardPayBillDialog.tsx` | 同上 |
| `features/add-transaction/ui/TransactionDrawerForm.tsx` | 同上 |
| `features/portfolio-actions/ui/PositionDetailDialog.tsx`（編輯列 date） | 同上 |

本 feature **不**強制遷移：`LedgerBooksMobileDialogs` 等 bottom sheet 內若另有 date（follow-up）。

## C. `apiErr`

| File | Action |
|------|--------|
| `features/manage-ledgers/api/ledgerInviteApi.ts` | 改 shared |
| `features/manage-ledgers/api/ledgerParticipantApi.ts` | 改 shared |
| `features/manage-ledgers/api/receiptA…

### Contract: shared primitives (058)

內部模組契約（TypeScript 表面）。實作時簽名可微調，語意不可變。

## `todayLocalYmd`

- **Module**: `@/shared/model/finance/scheduleTime`
- **Signature**: `todayLocalYmd(): string`
- **Returns**: 本地 `YYYY-MM-DD`
- **Invariant**: 產品碼不得再 export 第二份同名函式

## `DateField`

- **Module**: `@/shared/ui/DateField`
- **Props**: `{ value: string; onChange: (ymd: string) => void; required?: boolean; "aria-label"?: string; id?: string; disabled?: boolean }`
- **DOM**: `.date-field` > `input.ark-input[type=date][lang=en-CA]` + `.date-field-icon` SVG
- **A11y**: 支援 `aria-label`／外層 label；必填時 `required`

## `DialogShell`

- **Module**: `@/shared/ui/DialogShell`
- **Props** (概念):
  - `open: boolean`
  - `onClose?: () => void`
  - `closeOnBackdrop?: boolean`（default true；無 `onClose` 則不關閉）
  - `layer?: "overlay" | "drawer" | "dialog" | "portal"`（default `"dialog"` → `--ft-z-dialog`）
  - `variant?: "center" | "sheet"`（default `"center"`；**本 feature 呼叫端只使用 `center`**；`sheet` 預留、不遷移既有 mobile sheets）
  - `ariaLabel?: string`
  - `children: ReactNode`
- **Behavior**: portal to `document.body`；backdrop 使用 `var(--ft-glass-bg)` + blur；內容 `stopPropagation`；有 `onClose` 時支援 Escape 關閉（與 PositionDetail 對齊）

## `displayMoney`

- **Module**: `@/shared/lib/displayMoney`
- **Signature**: `displayMoney(amountsVisible: boolean, amount: number, code: string | null | undefined, opts?: { signed?: boolean; decimals?: boolean }): string`
- **Hidden**: `` `${currencySymbol(code)} •••••` ``（忽略 `opts`）
- **Visible**: `formatMoney(amount, code, opts)`（轉傳 `signed`／`decimals`，供持倉等呼叫端）
- **Compat**: `@/entities/tank` 可 re-export 同函式

## `apiErr`

- **Module**: `@/shared/api/apiErr`
- **Signature**: `apiErr(err: unknown, fallback: string): Promise<never>`
- **Behavior**: 若 ky `HTTPError` 且 JSON body 有 `error` 字串 → `throw new Error(error)`；否則 `throw…

## Architecture & ADR Link

全部跨 feature 原語放 `shared/`；tank entity 對 `displayMoney` 做相容 re-export，避免一次改爆所有 import。

Key decisions:
- **R1 — `todayLocalYmd` SSOT**: 唯一實作保留在 `@/shared/model/finance/scheduleTime`；刪除 feature／widget 本地複寫，改為 import（可經 `entities/schedule` re-export，但不新增第三份實作）。 - **Rationale**: 已有測試與引擎依賴；複寫易漂移（時區／格式）。 - **Alternatives considered**: 搬到 `shared/lib/date.ts` — 不必要，現有路徑已是領域日曆 SSOT。
- **R2 — `DateField` 合併與遷移範圍**: 新增 `@/shared/ui/DateField`（`date-field` + `ark-input` + `lang="en-CA"` + 既有 SVG）；`ScheduleDateField`／`FilterDateField` 改為 thin re-export 或直接刪除並改呼叫端。遷移範圍內所有產品 date 輸入（排程、流水篩選、貸款、帳本支出、投資買賣日、帳單等裸 `<input type="date">`）。 - **Rationale**: 兩實作已幾乎相同；裸 date 在 iOS／Edge 中文長日期會破壞版面（既有註解已說明）。 - **Alternatives considered**: 只抽 shared、不遷移裸 date — 無法滿足 SC-002。
- **R3 — `apiErr` 與 `errorMessage`**: `apiErr(err, fallback)` 放 `@/shared/api/apiErr`（解析 ky `HTTPError` JSON `error`）；`errorMessage(err, fallback)` 放 `@/shared/lib/errorMessage`（`err instanceof Error ? message : fallback`）。五處本地 `apiErr` 與 UI catch 改用。 - **Rationale**: 字面複製於 ledger／portfolio invite／participant／receipt；UI 層另有大量相同 ternary。 - **Alternatives considered**: 本 feature 一併做 invite API 工廠 — 屬高風險，FR-011 排除。
- **R4 — `newId(prefix)`**: `@/shared/lib/newId` 採用 `` `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}` ``（與 `loansPanelStyles.newId` 對齊）。**本 feature 必遷且僅遷**：`BanksPanel`、`OtherFundingPanel`、`loansPanelStyles` 三處本地 `newId`。其餘 inline `` Date.now `` id **out of scope**。 - **Rationale**: slice 長度 7 vs 8 已不一致；統一新產生格式即可，不改歷史 id；擴大範圍會產生無關 diff。 - **Alternatives considered**: crypto.randomUUID — 會改變 id 形狀與前綴慣例，超出本 feature。
- **R5 — `DialogShell` 與 z-token**: `@/shared/ui/DialogShell`：`createPortal` + fixed overlay（`var(--ft-glass-bg)` + blur）+ 置中；預設 `z-index: var(--ft-z-dialog)`；可選 `layer` 對應 token。`closeOnBackdrop` 可關。API 可預留 `variant: "sheet"`，但**本 feature 不遷移** `LedgerBooksMobileDialogs` 等既有 bottom sheet。遷移置中 modal：`BankBillPayDialog`、`BankBillHistoryDialog`（現 z=50）、`CreditCardPayBillDialog`、`PositionDetailDialog`、`LoanWorkspaceDialog`、`TankMonthlyDetailsDialog`、`PersonalPortfolioPanel` 內嵌 modal。既有 `.drawer-overlay`：將硬編 `z-index: 2000` 改為 `var(--ft-z-overlay)`；不重寫 Settings／Transaction drawer 結構。 - **Rationale**: z=50 與 z=2000 混用是具體 bug 風險；token 已有 overlay/drawer/dialog/portal。 - **Alternatives considered**: 只修 bill dialog 的 50→2000 — 不夠滿足共用殼 …
- **R6 — `displayMoney` 統一**: 實作移至 `@/shared/lib/displayMoney`；簽名含可選 `opts?: { signed?: boolean; decimals?: boolean }`。可見態＝`formatMoney(amount, code, opts)`（持倉等可轉傳 opts）；隱藏態＝`` `${currencySymbol(code)} •••••` ``（忽略 opts）。`entities/tank` re-export。刪除／改寫 `LoanDetailView`、`LoanDetailDialog`、`PositionDetailDialog` 本地 `maskMoney`。`BankBillHistoryDialog` 的無隱私本地 `displayMoney(amount)` 改呼 `formatMoney`。 - **Rationale**: Spec assumption：tank 隱藏格式為產品標準；可見態須保留持倉 signed／decimals。 - **Alternatives considered**: 隱藏態不加幣別符號 — 與 tank 既有 UX 衝突，拒絕；可見態不支援 opts — 會倒退 PositionDetail 格式。
- **R7 — 文件**: 本 feature **只更新** `docs/ui-kit.md` §1 登錄 `DateField`、`DialogShell`、`displayMoney`，並註 `apiErr`／`errorMessage`／`newId`；不強制改 `docs/patterns.md`（即滿足 FR-010）。 - **Rationale**: constitution VI／ui-reuse 要求新 shared 原語入冊；patterns 非本輪必要。

Full decision record: [docs/adr/058-shared-ui-primitives.md](../docs/adr/058-shared-ui-primitives.md).
