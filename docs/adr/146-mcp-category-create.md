# ADR 146：MCP 新增個人科目與群組

- **狀態**：已採用（2026-12-21）
- **規格**：[146-mcp-category-create.md](../../specs/146-mcp-category-create.md)

## 背景

fin-tank MCP 原本提供 17 項工具（12 項個人與共享讀取、3 項交易／流水新增／更新），科目與群組相關僅有唯讀工具 `list_categories` 與 `list_ledger_categories`。外部 AI 協助記帳時若缺少對應科目，無法直接建立個人科目群組或科目。

## 決策

1. **獨立 OAuth Scope（`finance:categories:create`）**
   - 依最小權限原則新增獨立 scope `finance:categories:create`（置於 `ALL_SCOPES` 的 `finance:transactions:create` 之後），不默默擴大既有 `finance:transactions:create`。
   - `/oauth/authorize` 同意頁新增預設不勾選的核取方塊，僅在用戶端請求且使用者明確同意時核發。
   - HTTP 閘道（`server.ts`）與工具層（`tools.ts`）雙重檢查。
2. **新增 `list_category_groups`（`finance:read`）以涵蓋空群組**
   - 不更動既有 `list_categories` 回傳格式（維持向後相容），獨立新增 `list_category_groups` 查詢所有未刪除個人群組（包含尚無科目的空群組）。
3. **複用 `oauth_idempotency_keys` 並加前綴隔離（零 D1 schema 異動）**
   - 冪等鍵依工具加上 `cat_group:` 與 `cat:` namespace 前綴，避免與 `create_personal_transaction`／`create_ledger_expense` 或彼此衝突。
   - Payload hash 以 trim 後的值計算；重放時若目標 row 已被軟刪除（`is_deleted = 0` 查無），安全回傳 `conflict` 而非復活或洩漏已刪除資料。
4. **個人限定、僅限新增與防重保護**
   - 僅操作個人 `category_groups` 與 `categories`（不含共享帳本），不提供修改或刪除。
   - 名稱 trim 後限制 `1..60` 字元；同使用者（群組）及同 `(user_id, group_id, type)`（科目）採 `LOWER(TRIM(name)) = LOWER(?)` 不分大小寫防重。
   - 建立成功後呼叫 `notifyPersonalDirty(..., ["categories"])`，讓開啟中的前端即時同步。

## 取捨

- **不沿用 `finance:transactions:create`**：既有已授權客戶端需重新同意授權才能建立科目／群組，但可單獨控制寫入權限，與既有共享帳本 scope 分離原則一致。
- **不改 `list_categories`**：多一次 `list_category_groups` 工具呼叫換取完整向後相容與明確的空群組查詢語意。
