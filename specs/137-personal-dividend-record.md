# 137 個人投資基金／ETF 配息記錄

Living spec. ADR [137](../docs/adr/137-personal-dividend-record.md)。

## 1. Overview & Requirements

為個人「投資」頁面（`/personal` 桌機第 2 欄與手機「投資」分頁）的**基金（`fund`）與 ETF（`etf`）**持倉提供配息記錄、配息再投資（DRIP）、持倉詳情累計配息顯示，以及配息明細刪除作廢功能。僅作用於個人投資領域，不涉及共享投資簿（`/share`），無新增投資型水箱類別，亦無 D1 SQL schema 變更。

| ID | Requirement |
|----|-------------|
| FR-001 | 個人投資持倉卡片僅為 `asset_class` 正規化後屬 `"fund"` 或 `"etf"` 的持倉顯示「配息」按鈕（`stock` 不顯示） |
| FR-002 | 配息表單收集並驗證：日期（必填，預設 `todayLocalYmd()`）、入帳可投資水箱（必填）、配息金額（必填且嚴格 `> 0`）、收入科目（必填）、備註（選填）與 DRIP 核取方塊／單位數 |
| FR-003 | 送出一般現金配息時，依標的幣別計入所選入帳水箱、建立 `kind: "dividend"` 交易並納入月度投資損益與總覽近期投資流水，原持倉 `quantity` 與 `cost_basis` 不變 |
| FR-004 | 配息紀錄沿用持倉標的 `Instrument.currency`（`TWD`／`USD`），寫入時依 `rates[currency]` 鎖定 `exchange_rate`（`TWD` 或異常時為 `1.0`） |
| FR-005 | 「投資詳情」（`PositionDetailDialog`）於基金／ETF 持倉或已有歷史配息（`totalDividends > 0`）時顯示「累計配息」摘要（遵守 `amountsVisible` 遮罩），明細列依 `(date desc, id desc)` 呈現日期、入帳水箱、科目與自訂備註 |
| FR-006 | 支援可選「配息再投資（DRIP）」：勾選時必填 `> 0` 之再投資單位數，同時寫入 `div-*` 與配對 `drip-*` 買入交易使持倉數量／成本增加且水箱淨變動為 `0`；配息列與 `drip-*` 列皆不可編輯 |
| FR-007 | 「投資詳情」每筆配息列右側提供獨立「刪除配息」按鈕（非整列按鈕），經 `window.confirm`（區分一般／DRIP 文案）確認後呼叫 `deletePositionDividend` 沖銷水箱；若含配對 `drip-*` 則先經 `replayCancelPositionBuy` 確認無後續賣超後原子軟刪兩筆並重算持倉與後續 `realized-*` |
| FR-008 | 收入科目預選規則僅比對未刪除 `type: "income"` 且名稱含「配息」（排除「非配息」）的科目（優先「投資」群組），**不回退「股息」**；若完全找不到含「配息」之收入科目，表單預設 UI sentinel `投資 · 配息（送出時自動建立）`，於送出時冪等補齊「投資」群組（若缺）與「配息」收入科目後寫入，使用者無須先手動建立 |
| FR-009 | 表單與詳情於桌面與窄螢幕（≥ 375px）正常排版無水平溢位，且單一表單元件遵守狀態拆分慣例（`PortfolioDividendForm` 僅 2 個 `useState`＋`useRef` 追蹤手動選取不被非同步載入覆蓋） |
| FR-010 | 嚴格限縮於個人持倉與個人交易流水，不變更共享投資簿或 D1/API schema |

## 2. Data Model

無新表、無新欄位，完全沿用既有 `Transaction`、`Position`、`CategoryGroup`、`CategoryItem` 與 `FundingLocation`（`apps/web/src/shared/model/finance/types.ts`）：

| 紀錄類型 |關鍵欄位約定 |
|---------|-------------|
| **一般現金配息 (`div-*`)** | `id: div-${position.id}-${now}`、`kind: "dividend"`、`category_id` 為使用者所選（或自動建立之）「配息」收入科目、`amount > 0`、`quantity: null`、`currency` 繼承標的、`exchange_rate` 寫入鎖定、`description` trim 後預設 `"配息"` |
| **配對 DRIP 買入 (`drip-*`)** | 僅在 DRIP 勾選時寫入同時間戳 `now`：`id: drip-${position.id}-${now}`、`kind: "buy"`、`category_id: "system-buy"`、`amount: -amount`、`quantity: reinvestQuantity > 0`、`description: "配息再投資"`；`Position` 同步 `+reinvestQuantity` 與 `+amount` |
| **自動補齊分類預設值** | 常數 `DEFAULT_INVEST_GROUP_ID = "group_invest_default"`（`name: "投資"`）、`DEFAULT_DIVIDEND_CATEGORY_ID = "cat_invest_dividend_default"`（`name: "配息"`、`type: "income"`）；若預設 ID 已被使用者改名／改類為現役列，改配 `group_invest_${now}`／`cat_invest_dividend_${now}` 以不覆蓋使用者設定 |
| **UI Sentinel（不持久化）** | `AUTO_DIVIDEND_CATEGORY_VALUE = "__auto_invest_dividend__"` 僅存在於表單與 hook 提交邊界，送出前解析為真實 `category_id` |

明細投影 `PositionTradeDetailRow`（`portfolio.ts`）擴充 `description: string | null`，使詳情列可顯示自訂配息備註（與預設 `"配息"` 區分）。

## 3. API / Store Contracts

無後端 API 變更；多裝置同步沿用既有 `POST /api/sync`（`category_groups → categories → transactions` + `positions` / `funding_locations`）。

### Pure Helpers（`apps/web/src/shared/model/finance/portfolio.ts`）

- `canRecordDividendAssetClass(assetClass: unknown): boolean` — 僅 `"fund"` / `"etf"` 為 `true`。
- `sumPositionDividends(transactions: Transaction[] | undefined, positionId: string): number` — 加總 `is_deleted !== 1 && kind === "dividend"` 之 `amount`。
- `pickDefaultDividendCategoryId(categories: CategoryItem[], groups: CategoryGroup[]): string` — 篩選未刪除 `type === "income"` 且 `name.includes("配息") && !name.includes("非配息")`，優先回傳「投資」群組內項目，否則任一群組匹配項，皆無回傳 `""`（不選「股息」）。

### Zustand Actions（`apps/web/src/shared/model/finance/financeActions/personalPortfolio.ts`）

- `recordDividend(input)` — 寫入 `div-*`（及可選 `drip-*`），使用 `toPositionRow` 剝除 `PositionView` 欄位、鎖定 `exchange_rate`、更新水箱並呼叫 `requestSyncOnWrite()`。
- `deletePositionDividend(input): string | null` — 檢查 `kind === "dividend"` 與 `position_id`，軟刪 `div-*`（及配對未刪除 `drip-*`）；若有 `drip-*` 先經 `replayCancelPositionBuy` 防止賣超並重算持倉與後續 `realized-*`，失敗回傳中文錯誤訊息且不寫入。
- `ensureDefaultDividendCategory(seeds?): string` — 結合 `state` 與 React Query `seeds` 檢查，已有符合之「配息」收入科目則直接回傳其 ID；否則冪等確保「投資」群組與「配息」收入科目（不覆蓋已改名／改類之現役預設 ID 列）並呼叫 `requestSyncOnWrite()`。

### Replay Guard（`apps/web/src/shared/model/finance/positionReplay.ts`）

- `replayPositionTrade` 明確拒絕編輯 `drip-*` 交易（回傳不可編輯錯誤）。

## 4. Architecture & ADR Link

決策見 [ADR 137](../docs/adr/137-personal-dividend-record.md)。相關檔案：

- `apps/web/src/shared/model/finance/portfolio.ts` — 純函式 `canRecordDividendAssetClass`、`sumPositionDividends`、`pickDefaultDividendCategoryId`、常數與 `PositionTradeDetailRow.description`。
- `apps/web/src/shared/model/finance/positionReplay.ts` — `drip-*` 不可獨立編輯防護與 `replayCancelPositionBuy` 重放。
- `apps/web/src/shared/model/finance/financeActions/{types,personalPortfolio}.ts` — `recordDividend`、`deletePositionDividend`、`ensureDefaultDividendCategory` 與 `toPositionRow`。
- `apps/web/src/entities/category/ui/PersonalCategorySelect.tsx` — 支援 `extraTopOptions` 於科目下拉頂端顯示自動建立選項。
- `apps/web/src/features/portfolio-actions/ui/PortfolioDividendForm.tsx` — 受控配息表單（含穩定 `AUTO_DIVIDEND_TOP_OPTIONS`、`categoryTouchedRef` 保護使用者手動選項）。
- `apps/web/src/features/portfolio-actions/ui/usePersonalPortfolioWorkspace.ts` — `defaultDividendCategoryId`、`openDividend`、`handleDividendSubmit`（解析 `AUTO_DIVIDEND_CATEGORY_VALUE`）。
- `apps/web/src/features/portfolio-actions/ui/PersonalPortfolioPanel.tsx` — 「配息」入口按鈕閘門與對話框掛載。
- `apps/web/src/features/portfolio-actions/ui/PositionDetailDialog.tsx` — 「累計配息」摘要、自訂備註顯示、`刪除配息` 兄弟按鈕、`drip-*` 隱藏編輯／取消入口。
