# 143 問帳 AI 強化（持倉／配息／貸款／退休／淨資產快照讀取＋快捷提問與流水修正連結）

Living spec. ADR [143](../docs/adr/143-chat-ai-enhancements.md)。

## 1. Overview & Requirements

將問帳助理（`POST /api/chat` ＋ `AiStreamPractice`）從 8 項擴充至 **13 項**唯讀財務工具，一次補齊個人投資持倉與共享投資權益、年度配息報表、進行中貸款與利率明細、退休規劃 FIRE 進度與年金合計、跨月淨資產歷史快照（嚴格 `SELECT` 唯讀）；前端新增空白狀態 6 枚快捷提問晶片、標題列「新對話」重啟按鈕，以及透過 `verifiedTxIds` 白名單驗證之站內 `/personal?tx=<id>` 修正連結（手機停靠模式點擊自動收合面板，AI 幻覺未驗證識別碼降級為純文字）。本次功能零 D1 資料庫結構遷移。

**已收斂設計確認**：
- 退休規劃問帳於伺服器端直接以 D1 最新已同步資產池、計畫參數與公私部門年金公式彙總達成率與目標金額，口徑與 `/retirement` 頁面一致；無計畫時誠實回報 `configured: false`。
- `?tx=` 站內修正連結採「單回合工具回傳識別碼白名單（`verifiedTxIds`）」驗證渲染；未命中白名單者降級為不可點 `<span data-unverified-tx-link="true">`；切換登入帳號時對話與白名單嚴格隔離。

| ID | Requirement |
|----|-------------|
| FR-001 | 唯讀 `get_portfolio_holdings` 回傳台幣總市值／成本／未實現損益／報酬率、個人標的明細（依市值降冪最多 25 檔＋`truncated` 註記）及獨立列示之 `shared_books_equity_twd`，不發明「投資水箱」 |
| FR-002 | 唯讀 `get_dividend_year` 支援指定四位西元年（預設台北當年），回傳年度台幣配息總額、現金／再投資（DRIP）拆解、非零月份分布與前 15 大標的摘要，保留已清倉標的歷史配息 |
| FR-003 | 唯讀 `get_loans` 回傳進行中貸款台幣總餘額與各筆未刪除貸款明細（支援 `open` 預設 / `paid_off` / `all`，上限 20 筆），含台北當日有效階梯年利率、月繳金額、還款日、起迄與寬限期 |
| FR-004 | 唯讀 `get_retirement_summary` 回傳目前年齡／目標退休年齡／預期壽命、目標模式與 FIRE 目標／達成率、連結資產池構成、月投入／退休後月生活費、預估勞保／勞退／國保年金合計；無計畫回 `{ configured: false }` |
| FR-005 | 唯讀 `get_net_worth_history` 由 `net_worth_snapshots` 取近期快照（`limit` 1..24，預設 12），回傳水箱／個人持倉／共享投資／貸款、含與不含扣債兩種淨值與 `source`（`auto`/`manual`），嚴格唯讀不觸發寫入 |
| FR-006 | 全數工具僅以 session 認證 `userId` 讀取資料，不採信模型參數中的使用者識別，並施加清單與字串長度有界上限 |
| FR-007 | `find_personal_transaction` 與 `list_spend_calendar`（僅 `dest_funding_id === null && (!kind || kind === "cash")`）回傳 `id` 欄位；系統提示指示模型僅以實際工具 `id` 附帶 `[說明](/personal?tx=<id>)` |
| FR-008 | 前端 `parseVerifiedPersonalTxId` 無條件檢查同源與 `verifiedTxIds` 白名單，命中才渲染 `react-router-dom` `<Link>`；未命中者降級為純文字 `<span>`；合法外部 `https?://` 維持新分頁 `rel="noreferrer"` |
| FR-009 | 手機 `dock="phone"` 點擊已驗證 `?tx=` 連結自動關閉問帳面板；每則助理回覆保存最多 30 筆 `verifiedTxIds` 於回合狀態與 `sessionStorage`，追問及重整後仍可點擊，切換 `user.id` 立即隔離 |
| FR-010 | 空白狀態顯示 6 枚快捷提問晶片（本月收支、淨資產與水箱、今年配息、投資持倉、貸款餘額、退休進度），單擊即送出；已有對話且非串流時顯示「新對話」按鈕清空對話與暫存 |
| FR-011 | 新增 UI 元件沿用 `--ft-*` 語意 token 與 `.ft-btn ft-btn--ghost`（零 Tailwind／硬編碼色票），375px 手機視寬自動換行且零水平溢位 |
| FR-012 | 新增金額折算、未實現損益、配息總計與達成率採 `currency.js` 運算並與總覽、月報「配息」／「資產」及 `/retirement` 頁面口徑零誤差一致 |

## 2. Data Model

- **D1 資料表（零結構遷移，嚴格唯讀）**：
  - `funding_locations` + `tank_types`（水箱資產池）
  - `instruments` + `positions`（個人持倉）
  - `portfolio_books` + `portfolio_members` + `portfolio_capital_events`（共享投資簿權益）
  - `transactions`（日常現金流水搜尋、支出日曆、年度配息）
  - `loans` + `loan_rate_periods`（貸款明細與階梯利率）
  - `retirement_plans` + `retirement_external_assets` + `retirement_cashflow_events`（退休規劃）
  - `net_worth_snapshots`（跨月淨資產快照 `SELECT`）
  - `system_configs`（`exchange_rates` 台幣折算表）
- **前端 `sessionStorage` 狀態（`ft-chat-thread:${userId}`）**：
  - `Turn` 擴充可選欄位 `verifiedTxIds?: string[]`（僅 `assistant` 回合保留，去重上限 `MAX_VERIFIED_TX_IDS = 30`）。
  - `keepLatestContext(turns)` 仍清除舊回合大包 `context` JSON，但保留所有留存助理回合的 `verifiedTxIds`。
  - `AiStreamPractice` 以耦合狀態 `{ key: storageKey, turns }` 與 `activeKeyRef` 鎖定 `user.id`，避免切換帳號或中斷串流時寫錯 `sessionStorage` key。

## 3. API & UI Contracts

- **後端 `CHAT_READ_TOOLS`（`apps/web/functions/lib/chatReads.ts` — 共 13 項唯讀工具）**：
  - 新增 5 項：
    1. `get_portfolio_holdings({})` → `{ total_market_twd, total_cost_twd, total_unrealized_pnl_twd, total_return_pct, shared_books_equity_twd, holding_count, truncated, holdings[<=25] }`
    2. `get_dividend_year({ year? })` → `{ year, total_twd, cash_twd, drip_twd, payout_count, cash_count, drip_count, by_month_twd, top_instruments[<=15], instrument_count, truncated }`
    3. `get_loans({ status?: "open" | "paid_off" | "all" })` → `{ filter, open_total_balance_twd, open_count, count, truncated, loans[<=20] }`
    4. `get_retirement_summary({})` → `{ configured: false, message }` 或 `{ configured: true, current_age, target_retirement_age, life_expectancy_age, target_mode, swr_pct, deduct_pensions_from_target, liquid_pool_twd, current_pool_twd, pool_breakdown_twd, fire_target_twd, fire_progress_pct, pre_retire_monthly_contribution_twd, post_retire_monthly_expense_twd, total_monthly_pension_twd, pension_breakdown_twd, external_asset_count, cashflow_event_count, missing_rate_currencies? }`
    5. `get_net_worth_history({ limit? })` → `{ read_only: true, current_month, total_snapshot_count, returned_count, has_loans, snapshots[<=24] }`
  - 升級 2 項：`find_personal_transaction` 每筆 `items` 附 `id`；`list_spend_calendar` `largest` 僅在 `dest_funding_id === null && (!kind || kind === "cash")` 時附 `id`。
- **前端 Deep Link 與快捷介面（`apps/web/src/widgets/settings-drawer/ui/`）**：
  - `extractVerifiedTxIds(rawContext)` 從 SSE preamble 的 `items` / `largest` 擷取最多 30 筆有效 `id` 並寫入該助理回合 `verifiedTxIds`。
  - `parseVerifiedPersonalTxId(href, verifiedSet)` 僅放行同源（`url.origin === origin`）且路徑為 `/personal`、查詢參數 `tx` 存在於 `verifiedSet` 之連結（阻擋 `//evil.example` 與非 HTTP 協定）。
  - `ChatQuickPrompts` 於 `turns.length === 0` 渲染 6 枚 `.ft-btn ft-btn--ghost` 晶片；有對話時於標題列顯示「新對話」按鈕（`disabled={busy}`）。

## 4. Architecture & ADR Link

決策見 [ADR 143](../docs/adr/143-chat-ai-enhancements.md)。相關檔案：

- **後端領域聚合與工具路由**：`apps/web/functions/lib/chatReadDomains.ts`、`apps/web/functions/lib/chatReads.ts`
- **前端輔助與 UI 元件**：`apps/web/src/widgets/settings-drawer/ui/chatHelpers.ts`、`apps/web/src/widgets/settings-drawer/ui/ChatQuickPrompts.tsx`、`apps/web/src/widgets/settings-drawer/ui/AiStreamPractice.tsx`
- **測試**：`apps/web/functions/lib/chatReadDomains.test.ts`、`apps/web/functions/lib/chatReads.test.ts`、`apps/web/functions/api/chat.test.ts`、`apps/web/src/widgets/settings-drawer/ui/AiStreamPractice.test.ts`、`apps/web/src/widgets/settings-drawer/ui/AiStreamPractice.ui.test.tsx`
