# ADR 133: MCP 更新個人現金流水

**Date**: 2026-11-27  
**Status**: Accepted  

## Context

130–132 完成讀單筆、建立含 `edit_path`、`personal_dirty`。助理記帳閉環仍缺**改單筆**。投資／共享帳本改刪維持 out of scope。v1 不新增獨立 OAuth scope，避免同意頁膨脹。

## Decision

1. **新工具** — `update_personal_transaction`；scope 沿用 **`finance:transactions:create`**（與 create 同寫入同意）。
2. **PATCH 語意** — 除 `transaction_id` 外，有出現在 payload 的欄位才覆寫；省略者保留 D1 原值；至少須一個 patch 欄位。
3. **Cash-only** — 僅 `is_deleted=0` 且日常流水（空/`cash` kind、無 `position_id`／`quantity`）；其他視為 `transaction not found`。
4. **驗證與儲存** — `mergeToCreateInput` + 既有 `validateCreateInput`；伺服端 LWW `updated_at`。
5. **Funding** — 先 `applyCashTransactionFundingEffects` unwind 舊列，再 `UPDATE`，再 apply 新列（與 create 共用 helper；非單一 D1 交易，mid-flight 由 focus/sync 自癒）。
6. **回應與通知** — 成功 body 同 `get_personal_transaction` + `edit_path`；best-effort `notifyPersonalDirty`（`transactions`／`funding`／`stats`）。
7. **模組** — `updatePersonalTransaction.ts`；自 `createTransaction` 匯入 load／validate／funding helper，不複製規則。

## Consequences

- **Positive**: 記帳讀→建→改正流程完整；scope 不變；與 Web sync 欄位語意一致。
- **Negative**: 無 MCP 軟刪／樂觀鎖；funding 三步驟非原子；SC-002 仍靠手動或測試帳驗證 Web pull。