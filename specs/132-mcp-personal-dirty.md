# 132 MCP 個人記帳後 `personal_dirty` 通知

Living spec. 延伸 [110](110-personal-dirty-ws.md)／[ADR 110](../docs/adr/110-personal-dirty-ws.md)；對齊 [121 MCP 共享記帳 `ledger_dirty`](../docs/adr/121-mcp-shared-ledgers.md) 模式。

## Overview

`create_personal_transaction` 成功寫入 D1 後，對**同一 `user_id`** best-effort 推送 `{ type: "personal_dirty", domains, at }`，讓已登入 Web／PWA（UserPresence WS）invalidate `transactions`／`funding`／`stats`，不必等 focus sync。

| ID | Requirement |
|----|-------------|
| FR-001 | 新建個人交易成功（非冪等 replay-only 短路）→ `notifyPersonalDirty` |
| FR-002 | Domains：`transactions`、`funding`、`stats` |
| FR-003 | 缺 `USER_PRESENCE`／DO 失敗不得讓 MCP 回應失敗 |
| FR-004 | 冪等 hit 不重複 INSERT → 不強制再通知（與無新寫入一致） |
| FR-005 | Out of scope：MCP 改刪、共享帳本、改 `data.*` watermark |

## Implementation

- `#fn/mcp/createTransaction.createPersonalTransaction` → `notifyPersonalDirty`
- `#fn/mcp/tools` 傳 `notifyEnv`（`mcp.ts` 已含 `USER_PRESENCE`）
- 測試：`createTransaction.harness.test.ts` mock DO notify body