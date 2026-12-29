# ADR 128: 個人流水 `?tx=` 深連結

**Date**: 2026-11-26  
**Status**: Accepted  

## Context

url-query Q5 延後：`?tx=` 無法分享／返回修正流水。需與既有 path×query（ADR 005）、`?loan=` 行為一致，並從總覽與錯 path 入口導正。

## Decision

1. **Query 鍵** — `PERSONAL_UI_QUERY_KEYS` 新增 `tx`；`usePersonalTxEdit`（nuqs）：開啟 `history: push`、關閉／儲存後 `replace` 清 `tx`。
2. **深連結橋** — `usePersonalTxDeepLink` 同步 URL 與記帳抽屜；`findEditableCashTx` 與 compose 共用查找（僅 `kind === cash`）。
3. **錯 path 導正** — `mapTxEditDeepLink` 於 `useUrlPageUiSync` 在 viewport 映射**之前**將非 `/personal` 的 `?tx=` `replace` 至 `/personal`（保留全域 `drawer` 等）。
4. **入口** — 總覽本月流水摘要 `Link` → `/personal?tx=`；canonicalize 時 `tx` 優先於 `loan`。
5. **驗證** — `urlPageUi.test`、`usePersonalTxDeepLink.test`；無 D1／Workers 變更。

## Consequences

- **Positive**: 可分享修正連結、瀏覽器返回關抽屜、總覽與 URL 行為一致。
- **Negative**: 深連結僅覆蓋 cash 流水；投資 kind 須在產品 UI 開啟（Out of Scope）。