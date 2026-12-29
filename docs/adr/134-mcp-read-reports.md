# ADR 134: MCP 讀取全年收支、投資年度與支出日曆

**Date**: 2026-11-27  
**Status**: Accepted  

## Context

助手已能用 `get_month_stats` 問單月，但全年日常收支、全年個人投資進出、單月支出日曆的查詢函式已存在卻未註冊成工具。不應重寫 SQL，也不應新增 OAuth 範圍或寫入。

## Decision

1. **三個讀取工具** — `get_year_cashflow`、`get_invest_year`、`list_spend_calendar`，登記於 `READ_TOOLS` 與 `TOOL_NAMES`。不把全年塞進 `get_month_stats` 的參數。
2. **沿用既有查詢** — 分別呼叫 `getYearCashflowStats`、`getInvestYearStats`、`listSpendCalendarMonth`。口徑、已刪排除、個人持倉範圍與 2000 筆上限留在 helper。
3. **同意不變** — 沿用 `finance:read`。不新增 scope、同意頁、資料表或畫面。
4. **工具邊界驗證** — 省略年／月用台北當年／當月。年份須為 1970–2100 的四位數字；月份須為有效 `YYYY-MM`。格式錯誤回工具錯誤，不含財務內容。`SpendCalendarOverflowError` 轉成工具錯誤，不回部分清單。`get_month_stats` 共用同一個月分規則。

## Consequences

- **Positive**: 一次工具呼叫對齊產品月報、投資年度與支出日曆；範圍與同意頁不變。
- **Negative**: 共享帳本、共享投資簿、貸款、排程與任何寫入仍不在這三個工具。格式不合 schema 的輸入由 SDK 拒絕，中文錯誤只涵蓋到達 handler 的範圍外年份與無效月份。
