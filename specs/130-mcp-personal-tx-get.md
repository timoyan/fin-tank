# 130 MCP `get_personal_transaction`

Living spec for AI context. ADR: [docs/adr/130-mcp-personal-tx-get.md](../docs/adr/130-mcp-personal-tx-get.md)（個人讀工具族延伸 [121](../docs/adr/121-mcp-shared-ledgers.md)）

## Overview & Requirements

`finance:read` 工具 **`get_personal_transaction`** 依 `transaction_id` 自 D1 讀一筆個人 `transactions`（僅 `is_deleted=0`）。對齊 Web `/personal?tx=` 深連結 id；不新增 OAuth scope；無 update/delete。

| ID | Requirement |
|----|-------------|
| FR-001 | 輸入 `transaction_id`（必填） |
| FR-002 | Scope `finance:read`；`READ_TOOLS`／`requiredScopeForTool` 閘門 |
| FR-003 | 空白、缺失、他戶、軟刪 → 均一 `transaction not found` |
| FR-004 | 成功 payload 與 `list_transactions` 單項同形（`mapTransactionRow`） |
| FR-005 | Out of scope：改刪個人交易、共享帳本列 |

**Success**: 單元測 `getPersonalTransaction.test.ts`；`tools.test`／`server.scope`／`ledgerReads` scope 斷言。

## Data Model

沿用 `transactions`、`categories`（JOIN 顯示名）。無 schema 變更。

| 欄位 | 備註 |
|------|------|
| `transactions.id` | MCP 輸入 `transaction_id` |
| `transactions.user_id` | 與 OAuth `userId` 綁定 |
| `transactions.is_deleted` | 查詢固定 `= 0` |

## API Contracts

- **MCP tool** `get_personal_transaction` — `inputSchema: { transaction_id: string }`；成功 JSON 文字項；失敗 `mcpTextResult(message, isError: true)`。
- **實作** — `#fn/mcp/transactionsList.getPersonalTransaction`；`#fn/mcp/tools.registerFinTankTools`。

## Architecture & ADR Link

| 區域 | 模組 |
|------|------|
| 查詢／映射 | `apps/web/functions/lib/mcp/transactionsList.ts` |
| 註冊／閘門 | `apps/web/functions/lib/mcp/tools.ts`, `server.ts` |
| 測試 | `getPersonalTransaction.test.ts`, `ledgerReads.test.ts`, `tools.test.ts` |
| Web 對齊 | ADR [128](../docs/adr/128-tx-deeplink.md) `?tx=` |