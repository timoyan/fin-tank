# ADR 149: 聊聊口語分析與草稿確認寫入

**Date**: 2026-12-25  
**Status**: Accepted  

## Context

站內助理原名「問帳」，只能用較完整的問句查帳。這次要把可見名稱改成「聊聊」，接受日常口語分析，並讓使用者用口語提出既有畫面本來就能新增的財務事件。財務寫入若交給模型直接入帳，口語誤解會立刻變成錯帳；草稿若只放在瀏覽器，重新整理、重複確認與跨裝置都難以保證只寫一次。

共享投資簿現行 schema 沒有簿內標的與持倉，畫面能新增的只有資本異動。主檔新增、刪改既有紀錄、改市價、邀請與收據上傳不在這次範圍。

## Decision

1. **產品可見名稱一律改為「聊聊」** —
   - 入口、面板標題、無障礙名稱、命令面板標題／說明／關鍵字都改名，不保留「問帳」作為畫面文字或搜尋別名。
   - 既有查帳範圍、6 則快捷提問、可補的口語示例、新對話、停止回覆、對話暫存與已驗證 `?tx=` 連結維持可用。

2. **模型只提案，確認才寫入** —
   - `POST /api/chat` 可呼叫既有唯讀工具、`list_chat_catalog` 與 `propose_finance_event`。提案只建立 D1 `chat_event_drafts` 的 pending 列，不寫財務表。
   - 使用者在草稿卡改正後，另以 session 請求 `PATCH /api/chat/drafts/:id`、`POST .../confirm`、`POST .../cancel`。打字「確認」不會入帳。
   - 草稿綁定 `user_id`，時效 30 分鐘。確認以 pending→confirmed 的 CAS 消耗；同一草稿再確認回放同一 `confirmed_ref`。

3. **名稱由伺服器解析，不信任模型填的內部 id** —
   - 提案接受口語名稱。唯一對上就填入，零筆或多筆則標示需選擇。唯一對上後仍回傳完整 `choices`，讓使用者確認前能改正水箱、科目、標的、帳本、投資簿、貸款、銀行與轉出／轉入。
   - 給模型的 tool 訊息只帶 `id`、`kind`、`status`、`fields`、`missing`；完整 `choices` 只放在給前端的 SSE `context.draft`。

4. **查詢與記帳分流** —
   - 模型負責口語理解與工具選擇。`chatLooksLikeQuery` 作為事後安全否決；`chatLooksLikeWrite` 決定是否再開一輪工具。
   - 查詢句拒絕 `propose_finance_event`。記帳句若第一輪沒有草稿且不是終局拒絕，最多再開一輪工具。說明串流固定 `tool_choice: none`。
   - 沒有金額的「怎麼／如何」教學句不當成寫入；同一句既有金額又像查詢時，提出草稿並請在草稿卡確認。

5. **確認後走既有領域規則寫入 D1** —
   - 個人支出／收入／轉帳重用 `createPersonalTransaction`；共享帳本明細重用 `createLedgerExpense` 與 sharing 寫入矩陣。
   - 個人買賣、配息、投資簿資本與貸款提前清償在伺服器對齊既有 sync／畫面規則。共享帳本不扣個人水箱；投資簿資本不扣個人水箱、不改個人持倉。
   - `portfolio_invest_buy`／`portfolio_invest_sell` 只回說明，不建可確認草稿。
   - 聊聊寫入使用內部 inactive OAuth client `chat-session` 與 grant，讓既有冪等鍵外鍵成立；外部 OAuth 不能使用這個 client。

6. **草稿卡可改正、確認、取消** —
   - 日期、金額、說明、數量、類型與資本類型可改；有 `choices` 的關鍵欄位一律用 `AppSelect`。
   - `missing` 非空時「確認入帳」停用。確認成功後提供既有查看路徑，並 `triggerSync("all")`。

## Consequences

- **Positive**: 口語記帳先給使用者核對，模型路徑不能直接改帳；重複確認、取消、過期與跨使用者草稿都有伺服器狀態。查帳能力與改名前相同，名稱統一為「聊聊」。
- **Negative**: 新增 `chat_event_drafts` 與草稿 API。個人流水／共享明細仍重用非單一原子 batch 的 MCP 寫入輔助函式；INSERT、水箱影響與冪等鍵之間若中途失敗，重試仍可能重複，這是既有 MCP 殘餘風險，不是這次規格要重寫的範圍。本地 `yarn dev` 仍呼叫遠端 Workers AI。
