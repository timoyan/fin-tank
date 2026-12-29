# 133 MCP `update_personal_transaction`

Living spec. 延伸 [130](130-mcp-personal-tx-get.md)、[131](131-mcp-create-tx-edit-path.md)、[132](132-mcp-personal-dirty.md)；ADR [133](../docs/adr/133-mcp-update-personal-transaction.md)。

## 1. Overview & Requirements

助理以 `transaction_id` 局部修正個人 **cash** 流水（日期、金額、科目、水箱、備註等）。成功後客戶端經 `personal_dirty` 刷新讀模型，並可用 `edit_path` 開 Web 修正抽屜。

| ID | Requirement |
|----|-------------|
| FR-001 | 工具 `update_personal_transaction`；必填 `transaction_id` + 至少一個 patch 欄位（對齊 create 可寫欄位） |
| FR-002 | OAuth **`finance:transactions:create`**（v1 無獨立 update scope） |
| FR-003 | 僅本人、`is_deleted=0`、cash 日常列；投資／有 `position_id` 拒絕 |
| FR-004 | 伺服端產生 `updated_at`（LWW） |
| FR-005 | 金額／轉帳驗證與 create 相同 |
| FR-006 | 成功 JSON 同 `get_personal_transaction` + **`edit_path`** |
| FR-007 | 成功後 best-effort `notifyPersonalDirty`（缺 DO 不讓 MCP 失敗） |
| FR-008 | Out of scope：MCP 刪除、冪等鍵、改 `is_deleted`、投資寫入 |

**Patch 欄位**：`date`、`amount`、`currency`、`exchange_rate`、`source_funding_id`、`dest_funding_id`、`category_id`、`description`。`dest_funding_id`／`description` 可 PATCH `null` 以清除轉帳目的或備註。

**Quickstart**：OAuth（create scope）→ 取得 `transaction_id` → `update_personal_transaction` patch → Web 同帳號驗證 dirty／sync。

## 2. Data Model

無 schema migration。

| Entity | Use |
|--------|-----|
| `transactions` | `UPDATE` by `(user_id, id)`；`kind` 維持 cash |
| `funding_locations` | unwind 舊 bump + apply 新 bump |
| `categories` | patch 變更科目／金額時重驗 sign 規則 |

## 3. API Contract (`update_personal_transaction`)

**Scope**: `finance:transactions:create`

| Field | Required | Notes |
|-------|----------|-------|
| `transaction_id` | yes | UUID |
| `date` | no | YYYY-MM-DD |
| `amount` | no | 正數輸入（儲存符號依科目） |
| `currency` | no | |
| `exchange_rate` | no | |
| `source_funding_id` | no | |
| `dest_funding_id` | no | PATCH 可 `null` |
| `category_id` | no | |
| `description` | no | PATCH 可 `null` |

**Success**: 與 `get_personal_transaction` 單筆同形 + `edit_path`。

**Errors**: `transaction not found`（缺失、刪除、他戶、非 cash）；`invalid_input`（驗證、空 patch）；scope 不足由 MCP 層拒絕。

## 4. Architecture & Implementation

- `#fn/mcp/updatePersonalTransaction.ts` — `hasUpdatePatch`、`mergeToCreateInput`、`updatePersonalTransaction`、`personalTxUpdateMcpPayload`
- `#fn/mcp/createTransaction` — `validateCreateInput`、`loadTransaction`、`loadFunding`、`applyCashTransactionFundingEffects`、`personalTxCreateMcpPayload`（edit_path）
- `#fn/mcp/tools` + `#fn/mcp/server` — 登記工具；`requiredScopeForTool` 與 create 相同
- 測試：`updatePersonalTransaction.test.ts`（guard、非 cash）、`updatePersonalTransaction.harness.test.ts`（patch、金額→水箱差額）；`tools.test`／`server.scope.test` 14 工具