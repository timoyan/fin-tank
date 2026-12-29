# 131 MCP 建立交易回傳 `edit_path`

Living spec. 延伸 [130](130-mcp-personal-tx-get.md)／ADR [128](../docs/adr/128-tx-deeplink.md)。

## Requirement

`create_personal_transaction` 成功 JSON 除交易欄位外含 **`edit_path`**：`/personal?tx=<id>`（`encodeURIComponent`）。不新 OAuth scope；不強制絕對 URL（客戶端可接站台 origin）。

## Implementation

- `#fn/mcp/createTransaction.personalTxEditPath`
- `#fn/mcp/createTransaction.personalTxCreateMcpPayload`（新建與冪等 replay 共用）
- `#fn/mcp/tools` handler 回傳 `personalTxCreateMcpPayload`
- 測試：`createTransaction.test.ts`、`createTransaction.harness.test.ts`（冪等 replay + `edit_path`）