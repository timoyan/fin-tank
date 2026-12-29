# 134 MCP 全年收支、投資年度與支出日曆

Living spec. ADR [134](../docs/adr/134-mcp-read-reports.md)。

## 1. Overview & Requirements

已同意 `finance:read` 的助手可一次詢問全年日常收支、全年個人投資進出、單月支出日曆。不新增同意項目、資料表、畫面或寫入。

| ID | Requirement |
|----|-------------|
| FR-001 | `get_year_cashflow`：各月日常收入、支出、結餘與分開的投資損益，口徑同月統計 |
| FR-002 | `get_invest_year`：有買賣的個人標的、各月買入／賣出／淨投入，以及依幣別的全年合計 |
| FR-003 | `list_spend_calendar`：未刪除的日常與轉帳，不含買賣與系統／初始化。`get_month_stats` 使用同一個月分規則 |
| FR-004 | 省略年份用台北當年；省略月份用台北當月 |
| FR-005 | 年份須為 1970–2100 的四位數字；月份須為有效 `YYYY-MM`。否則拒絕且無財務內容 |
| FR-006 | 沒有資料時成功回傳所問年或月，清單為空 |
| FR-007 | 未授權、過期或撤銷時拒絕，且不含金額、科目或標的 |
| FR-008 | 支出日曆超過 2000 筆整月拒絕，不回部分清單 |
| FR-009 | 沿用 `finance:read`，不新增同意項目 |
| FR-010 | 三項皆不寫入、刪除或修改流水、持倉或水箱 |

空結果不是錯誤。已刪除流水不出現。共享帳本、共享投資簿與貸款不混入。他人資料不可讀。

## 2. Data Model

無新表、無新欄位。

| Tool | Shape |
|------|--------|
| `get_year_cashflow` | `year`、`months[]`（`month`、`income_twd`、`expense_twd`、`net_twd`、`investment_pnl_twd`、`by_category[]`） |
| `get_invest_year` | `year`、`instruments[]`（標的、各月買入／賣出／淨投入）、依原幣別的全年合計 |
| `list_spend_calendar` | `month`、`items[]`（日期、金額、幣別、科目、備註、轉帳目的、`updated_at`），日期由早到晚 |

## 3. API Contract

**Transport**: `POST /api/mcp`。**Auth**: Bearer + `finance:read`。**Writes**: 無。三個名稱都在 `READ_TOOLS` 與 `tools/list`。

| Tool | Input | Output |
|------|-------|--------|
| `get_year_cashflow` | `year` 可省略 | `getYearCashflowStats` JSON |
| `get_invest_year` | 同上 | `getInvestYearStats` JSON |
| `list_spend_calendar` | `month` 可省略 | `listSpendCalendarMonth` JSON |

**Errors**: 無 `finance:read` → `insufficient_scope`。壞年份 → `year 須為 1970-2100 的四位數字`。壞月份 → `month 須為 YYYY-MM`。日曆超過 2000 筆 → `SpendCalendarOverflowError` 訊息，無 `items`。

## 4. Architecture & Implementation

- `#fn/mcp/tools` — `parseYearArg`、`parseMonthArg`、`yearField`、`monthField`；三個工具只做範圍檢查與轉呼
- `#fn/mcp/server` — `READ_TOOLS` 三個名稱皆為 `finance:read`
- `#fn/mcp/yearStats`、`investYearStats`、`spendCalendar` — 既有查詢，本功能不改計算
- 測試：`tools.test`（`TOOL_NAMES` 長度 17、不含 delete）、`server.scope.test`、`tools.read-reports.test`（拒絕、超量、省略與有效參數轉呼）
