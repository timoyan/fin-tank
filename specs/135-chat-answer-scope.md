# 135 問帳補上淨資產、單筆流水與帳本結算

Living spec. ADR [135](../docs/adr/135-chat-answer-scope.md)。問帳結算改由 [136](./136-one-ledger-reply.md) 只回選中的那一本；本檔的餘額與單筆仍有效。

## 1. Overview & Requirements

登入者在問帳可以問淨資產與水箱、某一筆個人流水，以及自己有參與的共享帳本結算。不新增資料表、同意項目或寫入。既有的本月收支、全年日常收支、全年投資進出、單月支出日曆口徑不變。

| ID | Requirement |
|----|-------------|
| FR-001 | 淨資產為個人水箱餘額加個人持倉市值的台幣合計，不含共享投資持分，不扣貸款 |
| FR-002 | 水箱列出每個未刪除水箱的名稱、幣別與該幣別餘額；餘額 0 仍列出；已刪除不出現 |
| FR-003 | 單筆可依日期、金額、科目或水箱對到未刪除現金流水，回答日期、金額、幣別、科目與水箱 |
| FR-004 | 同一問最多 5 筆，並表明還有更多；不回整月流水 |
| FR-005 | 對不到或已刪除時說明沒有，不編造金額。給了卻不合法的條件回錯誤且不查 |
| FR-006 | 以自己有權限的帳本名稱問結算時，用顯示名稱回答已付、應分攤與淨額 |
| FR-007 | 結算沿用帳本頁：已刪除與收入不計，沒有分攤的舊支出只計略過筆數；淨額為已付減應分攤 |
| FR-008 | 非成員或沒有該名稱時不含金額。同名多本（含只差大小寫）不混算 |
| FR-009 | 問帳不新增、修改或刪除流水、水箱、持倉或帳本，也不把結算寫入個人水箱 |
| FR-010 | 數字只來自這一次查到的登入者資料。未登入沒有財務內容 |
| FR-011 | 既有四類問答口徑不變 |
| FR-012 | 無新表、無新同意。貸款明細、持倉明細、共享投資簿與帳本逐筆流水不在這次範圍 |

查詢對象只取 session。前面對話裡的數字不能直接當這一題的答案。

## 2. Data Model

無新表、無新欄位。下列是問帳交回模型的形狀。

| 形狀 | 欄位 |
|------|------|
| 餘額 | `net_worth_twd`；`tanks[]` 的 `name`、`currency`、`balance`（原幣，含 0） |
| 單筆 | `items` 最多 5（日期、帶正負金額、幣別、科目、水箱）；`more` 表示還有第 6 筆 |
| 結算 | 見 [136](./136-one-ledger-reply.md)。問帳不再一次回每本帳 |

同名顯示名稱保留第一筆，其後為「（2）」「（3）」。沒有名稱時用「未命名」。不回 user id。

## 3. API Contract

**Transport**: 既有 `POST /api/chat`。**Auth**: session。**Writes**: 無。

| 工具 | 參數 | 成功 |
|------|------|------|
| `get_balances` | 無 | 淨資產與未刪除水箱。不同幣別不可相加 |
| `find_personal_transaction` | `date`、`amount`、`category`、`tank` 至少一個 | `items`、`more` |
| `get_ledger_settlement` | `name` | 見 [136](./136-one-ledger-reply.md)。正好一本才回該本合計與各人結算 |

只有 `undefined`、`null` 與空白字串算省略。`amount` 不是有限數字（含「一百」）回 `amount 須為數字`。`category`／`tank` 不是字串回 `category 須為文字`／`tank 須為文字`。沒有任何條件回 `請指出日期、金額、科目或水箱`。壞日期回 `date 須為 YYYY-MM-DD`。以上都不查、不含金額。

單筆只含未刪除、`kind` 為空或 `cash`、無目的水箱的列，並排除科目「初始化」與群組「系統」。金額比對絕對值。問帳結算的選名與回覆形狀見 [136](./136-one-ledger-reply.md)。

## 4. Architecture & ADR Link

決策見 [ADR 135](../docs/adr/135-chat-answer-scope.md)。

- `apps/web/functions/lib/chatReads.ts` — 三個工具只做組裝。餘額呼叫 `loadExchangeRates`、`listFundingLocations`、`personalPositionsMarketTwd`、`computeNetWorthTwd`。單筆自查，不呼叫 `listTransactions`。結算呼叫 `listSharedLedgers`、`getLedgerSettlementView`、`listLedgerParties`。
- `apps/web/functions/api/chat.ts` — 仍一輪工具後串流。工具名單來自 `chatReadTools()`。
- MCP `tools/list` 不新增這三個名稱。
