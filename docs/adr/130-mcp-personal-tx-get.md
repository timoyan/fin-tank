# ADR 130: MCP 單筆讀取個人交易

**Date**: 2026-11-26  
**Status**: Accepted  

## Context

Web 已支援 `/personal?tx=<id>` 深連結（ADR 128）。助手在 `list_transactions` 分頁後常需針對單筆追問細節；僅靠列表會多輪呼叫且 id 易被截斷。不應擴大 OAuth 範圍或開放改刪。

## Decision

1. **一個新讀取工具** — `get_personal_transaction`，綁定既有 `finance:read`；登記於 `READ_TOOLS` 與 `TOOL_NAMES`。
2. **D1 單列查詢** — `getPersonalTransaction(db, userId, transactionId)`：`WHERE user_id = ? AND id = ? AND is_deleted = 0`；`categories` JOIN 限同 user。成功項經既有 `mapTransactionRow`，與 `list_transactions` 同形。
3. **均一 not found** — 空白 id、不存在、他戶列、軟刪皆回 `transaction not found`（不洩漏是否存在）。
4. **不開寫入** — 無 update／delete；共享帳本流水不在此工具（見 ADR 121）。

## Consequences

- **Positive**: 與深連結 id 對齊；助理可精準讀單筆；範圍不變，同意頁無新勾選項。
- **Negative**: 投資 tombstone／`include_deleted` 列表情境仍靠 `list_transactions`（MCP 參數尚未全曝露）；建立交易回傳尚未內建 Web 深連結 URL（後續增強）。