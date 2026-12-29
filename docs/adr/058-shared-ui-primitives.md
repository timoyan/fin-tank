# ADR 058: shared-ui-primitives

**Date**: 2026-09-27
**Status**: Accepted

## Context

收斂低／中風險共用原語：單一 `todayLocalYmd`、共用 `DateField`、`apiErr`／`errorMessage`／`newId`、portal `DialogShell`（z-token）、以及統一 `displayMoney` 遮罩。高風險 API／Members／Books 合併不在本 plan。技術路線：新原語進 `shared/`，既有呼叫端改 import；視覺遵守 constitution VI 與 `docs/ui-kit.md`。

## Decision

1. **R1 — `todayLocalYmd` SSOT** — 唯一實作保留在 `@/shared/model/finance/scheduleTime`；刪除 feature／widget 本地複寫，改為 import（可經 `entities/schedule` re-export，但不新增第三份實作）。 - **Rationale**: 已有測試與引擎依賴；複寫易漂移（時區／格式）。 - **Alternatives considered**: 搬到 `shared/lib/date.ts` — 不必要，現有路徑已是領域日曆 SSOT。

2. **R2 — `DateField` 合併與遷移範圍** — 新增 `@/shared/ui/DateField`（`date-field` + `ark-input` + `lang="en-CA"` + 既有 SVG）；`ScheduleDateField`／`FilterDateField` 改為 thin re-export 或直接刪除並改呼叫端。遷移範圍內所有產品 date 輸入（排程、流水篩選、貸款、帳本支出、投資買賣日、帳單等裸 `<input type="date">`）。 - **Rationale**: 兩實作已幾乎相同；裸 date 在 iOS／Edge 中文長日期會破壞版面（既有註解已說明）。 - **Alternatives considered**: 只抽 shared、不遷移裸 date — 無法滿足 SC-002。

3. **R3 — `apiErr` 與 `errorMessage`** — `apiErr(err, fallback)` 放 `@/shared/api/apiErr`（解析 ky `HTTPError` JSON `error`）；`errorMessage(err, fallback)` 放 `@/shared/lib/errorMessage`（`err instanceof Error ? message : fallback`）。五處本地 `apiErr` 與 UI catch 改用。 - **Rationale**: 字面複製於 ledger／portfolio invite／participant／receipt；UI 層另有大量相同 ternary。 - **Alternatives considered**: 本 feature 一併做 invite API 工廠 — 屬高風險，FR-011 排除。

4. **R4 — `newId(prefix)`** — `@/shared/lib/newId` 採用 `` `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}` ``（與 `loansPanelStyles.newId` 對齊）。**本 feature 必遷且僅遷**：`BanksPanel`、`OtherFundingPanel`、`loansPanelStyles` 三處本地 `newId`。其餘 inline `` Date.now `` id **out of scope**。 - **Rationale**: slice 長度 7 vs 8 已不一致；統一新產生格式即可，不改歷史 id；擴大範圍會產生無關 diff。 - **Alternatives considered**: crypto.randomUUID — 會改變 id 形狀與前綴慣例，超出本 feature。

5. **R5 — `DialogShell` 與 z-token** — `@/shared/ui/DialogShell`：`createPortal` + fixed overlay（`var(--ft-glass-bg)` + blur）+ 置中；預設 `z-index: var(--ft-z-dialog)`；可選 `layer` 對應 token。`closeOnBackdrop` 可關。API 可預留 `variant: "sheet"`，但**本 feature 不遷移** `LedgerBooksMobileDialogs` 等既有 bottom sheet。遷移置中 modal：`BankBillPayDialog`、`BankBillHistoryDialog`（現 z=50）、`CreditCardPayBillDialog`、`PositionDetailDialog`、`LoanWorkspaceDialog`、`TankMonthlyDetailsDialog`、`PersonalPortfolioPanel` 內嵌 modal。既有 `.drawer-overlay`：將硬編 `z-index: 2000` 改為 `var(--ft-z-overlay)`；不重寫 Settings／Transaction drawer 結構。 - **Rationale**: z=50 與 z=2000 混用是具體 bug 風險；token 已有 overlay/drawer/dialog/portal。 - **Alternatives considered**: 只修 bill dialog 的 50→2000 — 不夠滿足共用殼 …

6. **R6 — `displayMoney` 統一** — 實作移至 `@/shared/lib/displayMoney`；簽名含可選 `opts?: { signed?: boolean; decimals?: boolean }`。可見態＝`formatMoney(amount, code, opts)`（持倉等可轉傳 opts）；隱藏態＝`` `${currencySymbol(code)} •••••` ``（忽略 opts）。`entities/tank` re-export。刪除／改寫 `LoanDetailView`、`LoanDetailDialog`、`PositionDetailDialog` 本地 `maskMoney`。`BankBillHistoryDialog` 的無隱私本地 `displayMoney(amount)` 改呼 `formatMoney`。 - **Rationale**: Spec assumption：tank 隱藏格式為產品標準；可見態須保留持倉 signed／decimals。 - **Alternatives considered**: 隱藏態不加幣別符號 — 與 tank 既有 UX 衝突，拒絕；可見態不支援 opts — 會倒退 PositionDetail 格式。

7. **R7 — 文件** — 本 feature **只更新** `docs/ui-kit.md` §1 登錄 `DateField`、`DialogShell`、`displayMoney`，並註 `apiErr`／`errorMessage`／`newId`；不強制改 `docs/patterns.md`（即滿足 FR-010）。 - **Rationale**: constitution VI／ui-reuse 要求新 shared 原語入冊；patterns 非本輪必要。

8. **Structure** — 全部跨 feature 原語放 `shared/`；tank entity 對 `displayMoney` 做相容 re-export，避免一次改爆所有 import。

## Consequences

- **Positive**: 唯一實作保留在 `@/shared/model/finance/scheduleTime`；刪除 feature／widget 本地複寫，改為 import（可經 `entities/schedule` re-export，但不新增第三份實作）。 - **Rationale**: 已有測試與引擎依賴；複寫易漂移（時區／格式）。 - **Alternatives considered**: 搬到 `shared/lib/date.ts` 
- **Negative**: Items explicitly deferred in plan/research remain out of scope.
