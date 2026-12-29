# 146 MCP 新增個人科目與群組

Living spec. ADR [146](../docs/adr/146-mcp-category-create.md)。

## 1. Overview & Requirements

為 fin-tank MCP 新增個人科目群組查詢與個人科目／群組建立工具（共 3 項，工具總數 `17 → 20`），零 D1 schema 異動、零新增 npm 依賴。僅涵蓋個人帳本且僅支援新增（不提供修改／刪除）。

| ID | Requirement |
|----|-------------|
| FR-001 | 新增 `list_category_groups`（`finance:read`）列出所有未刪除個人群組（含尚無科目的空群組），不更動既有 `list_categories` 回傳格式 |
| FR-002 | 新增 `create_category_group` 建立個人科目群組（必填 `name`），自動產生 UUID 並回傳建立結果 |
| FR-003 | 新增 `create_category` 建立個人科目（必填 `name`、`group_id`、`type`），驗證目標群組存在、屬於目前使用者且未軟刪除 |
| FR-004 | 僅限個人帳本新增，不提供修改或刪除，不含共享帳本科目（`ledger_categories`） |
| FR-005 | 新增獨立 OAuth scope `finance:categories:create` 控管兩項建立工具；同意頁預設不勾選，HTTP 閘道與工具層雙重檢查 |
| FR-006 | 支援選填 `idempotency_key`（`cat_group:`／`cat:` 前綴隔離）；同鍵同內容重放原結果（若已軟刪回 `conflict`），同鍵不同內容回 `conflict` |
| FR-007 | 名稱自動 trim（長度 `1..60` 字元）；同使用者內群組防重、同 `(user_id, group_id, type)` 內科目防重（`LOWER(TRIM(name)) = LOWER(?)`） |
| FR-008 | 建立成功後呼叫 `notifyPersonalDirty(..., ["categories"])` 觸發個人科目領域即時失效通知 |
| FR-009 | 零 D1 schema 異動，複用既有 `category_groups`、`categories`、`oauth_idempotency_keys` |

## 2. Data Model

零資料庫結構異動，完全複用既有資料表：

- `category_groups(user_id, id, name, updated_at, is_deleted)`
- `categories(user_id, id, group_id, name, type, updated_at, is_deleted)`
- `oauth_idempotency_keys(user_id, grant_id, idempotency_key, request_hash, transaction_id, expires_at, created_at)`（以 `cat_group:<key>`、`cat:<key>` 命名空間隔離）

## 3. API & OAuth Contracts

- **OAuth Scope**：`finance:categories:create`（`SCOPE_FINANCE_CATEGORIES_CREATE`），位於 `ALL_SCOPES` 的 `finance:transactions:create` 之後；`/oauth/authorize` 顯示「建立個人科目與群組（finance:categories:create）」預設不勾選。
- **`list_category_groups`**（`finance:read`）：無參數，回傳 `Array<{ id: string; name: string }>`（依名稱 `COLLATE NOCASE` 排序，排除軟刪除）。
- **`create_category_group`**（`finance:categories:create`）：
  - 輸入：`{ name: string, idempotency_key?: string }`
  - 回傳：`{ id, name, updated_at }`
- **`create_category`**（`finance:categories:create`）：
  - 輸入：`{ name: string, group_id: string, type: "income" | "expense", idempotency_key?: string }`
  - 回傳：`{ id, group_id, group_name, name, type, updated_at }`
- **錯誤碼**：驗證錯誤、群組不存在／跨帳號／已軟刪（`not_found`）、重複名稱與冪等鍵衝突（`conflict`）、缺少 scope（HTTP `403` 含 RFC 6750 step-up `WWW-Authenticate` header／工具 `insufficient_scope`）。

## 4. Architecture & ADR Link

決策見 [ADR 146](../docs/adr/146-mcp-category-create.md)。相關檔案：

- **OAuth Scope 與同意頁**：
  - `apps/web/functions/lib/oauth/scopes.ts`（+ `scopes.test.ts`）
  - `apps/web/src/shared/oauth/scopes.ts`
  - `apps/web/src/pages/oauth/ui/AuthorizeConsentPage.tsx`（+ `AuthorizeConsentPage.test.tsx`）
- **MCP 目錄、建立邏輯與註冊**：
  - `apps/web/functions/lib/mcp/catalog.ts`
  - `apps/web/functions/lib/mcp/createCategory.ts`（+ `createCategory.test.ts`）
  - `apps/web/functions/lib/mcp/server.ts`（+ `server.scope.test.ts`）
  - `apps/web/functions/lib/mcp/tools.ts`（+ `tools.test.ts`）
