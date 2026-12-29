# ADR 135: 問帳補上淨資產、單筆流水與帳本結算

**Date**: 2026-12-02  
**Status**: Accepted  

## Context

問帳已能問本月收支、全年日常收支、全年投資進出與單月支出日曆。淨資產、水箱餘額、單筆流水與共享帳本結算的查詢函式已存在，但問帳一輪不能先列出再逐筆補查，也不能把整月流水或快照裡的最近交易塞進模型。

## Decision

1. **三個問帳專用讀取** — `get_balances`、`find_personal_transaction`、`get_ledger_settlement` 只出現在問帳工具清單。不登記進 MCP，不改 `POST /api/chat` 的一輪工具流程。
2. **餘額不走完整快照** — 淨資產用 `loadExchangeRates`、`listFundingLocations`、`personalPositionsMarketTwd` 與 `computeNetWorthTwd`，與個人快照同一公式，但不查本月收支與最近十筆。水箱餘額是各幣別，不可跨幣別相加。
3. **單筆用有上限的條件查詢** — 至少一個條件；日期、金額、科目、水箱為 AND。只含未刪除現金（無目的水箱），並排除科目「初始化」與群組「系統」。`LIMIT 6`，回前 5 筆與 `more`。給了卻不是合法值的條件回錯誤，不放寬查詢。
4. **結算由模型對名稱** — 這一輪不能先列出再補查，所以 `get_ledger_settlement` 不收名稱、不做比對，一次回每本帳。帳本合計的淨額是收入減支出（與帳本卡片相同）；各人結算另列，淨額加總約為 0，不是帳本淨額。內部 id 換成顯示名稱；同名加上（2）、（3）。不寫入個人水箱。

## Consequences

- **Positive**: 三個問題各一次查詢即可回答；登入者 id 仍只來自 session；既有四個問帳工具與 MCP 工具清單不變。
- **Negative**: 淨資產不含共享投資持分、不扣貸款。貸款明細、持倉明細、共享投資簿與帳本逐筆流水仍不在問帳。
