# ADR 082: 重新設計總覽

**Date**: 2026-09-21
**Status**: Accepted

## Context

總覽是登入預設頁。改版前淨資產最大，但持倉與共享持有為 0 時會從備註裡消失；本月只有收入與支出；記帳要先離開總覽。數字與四塊列表的範圍不該重做。

## Decision

1. **同一套投影。** 淨資產仍用 `getPersonalNetWorthTwd`（水箱、個人持倉、共享持有，不含負債）。本月仍用 `getMonthProjection`。結餘只在畫面算：收入 − 支出絕對值，不寫回流水。
2. **具名版面。** `.ft-dashboard-hero*` 寫在 `apps/web/src/index.css`。桌機 ≥768px 淨資產與本月並排；窄螢幕單欄。列表沿用 `.ft-dashboard-grid`（左流水、右共享）。不使用 Tailwind utility class。
3. **記帳留在總覽。** `pages/dashboard` 在第一次按「記帳」才掛 `TransactionComposeHost`。Host 用既有 `useTransactionListWorkspace` 與 `TransactionDrawer`，呼叫 `openNew()`，不換頁。抽屜開啟時鎖住 `document.body` 捲動；程式載入中顯示「正在開啟記帳」。
4. **頁面組裝。** 總覽 widget 不 import 流水 widget。Host 放在 `transaction-list`，由 dashboard page 掛上。

## Consequences

- **Positive**: 第一屏看得到家底、本月結餘與記帳。計算與列表目的地不變。
- **Negative**: 記帳抽屜的狀態機仍是整份流水 workspace hook，只是延到第一次按下才建立。總覽 hero 不再放匯率與「前往個人工作區」；那兩個入口留在原處。
