# ADR 060: 遠端帳本讀取增量與查詢效率

**Date**: 2026-09-27
**Status**: Accepted

## Context

在 **038 分塊同步已存在**的前提下，修正共享 GET 增量（成員不再整本重拉、他人新列仍可見）、以 **keyset** 取代 OFFSET 續傳、補齊對齊讀法的 D1 索引、收窄 MCP 水位查詢、本機水位改一次掃描。不新增同步通道、不改 LWW、不改 MCP tool 面。

## Decision

1. **R1 — 共享 pull：可存取集合 ∩ 增量時間** — 先求 `accessible_ids`。**內容子表與容器列**：`IN (accessible) AND updated_at > since`。**成員名冊**（`ledger_members`／`portfolio_members`）：僅 `IN (accessible)`，不加 since（完整快照，仍可 keyset 分頁）。禁止 `OR member_join_matched` 讓內容表整本重拉。

2. **R2 — 分頁：keyset 取代 OFFSET** — `GET /api/sync` 每表 `ORDER BY updated_at ASC, sort_key ASC`（sort_key 見合約；現行只 `ORDER BY updated_at`，同秒多列順序不穩）。續傳標記帶「本表已看到的最後 `(updated_at, sort_key)`」。單頁上限維持 1000（038）。

3. **R3 — 索引（對齊讀法，不掃全庫）** — | 讀法 | 索引 | |------|------| | 個人 sync `user_id + updated_at > since` | 熱表 `(user_id, updated_at)`（`bank_bill_payments` 已有則跳過） | | 共享子表 `container_id + updated_at` | `ledger_expenses(ledger_id, updated_at)`、`ledger_categories(ledger_id, updated_at)`、`portfolio_events(book_id, updated_at)` 等子表同級 | | MCP 月統計 `user_id + date LIKE` | `transactions(user_id, date)` | | MCP 列表／sync keyset | `transactions(user_id, updated_at, id)` 可與 sync 個人索引合併為一條複合（最左前綴仍服務 `updated_at > since`） | PK `(user_id, id)` **不夠**當增量索引（第二欄是 id 不是 updated_at）。

4. **R4 — MCP 讀取：縮查詢，口徑不變** — - `listFundingLocations`：SQL 排除 `is_deleted=1` 與產品 `affectsTankBalance` 會跳過的 `kind`（至少 `realized`）；**保留**現有 JS `projectNativeBalances`（匯率／轉帳符號與 `currency.js` 必須同測）。 - `getPersonalSnapshot`：避免對同一用戶無篩選地載入全部流水超過一次；`getMonthStats` 已有月份 `LIKE`，可傳入已載入的 rates，不重打 `system_configs`。 - **不**在 SQL 裡重寫整套水位公式（外幣鎖定匯率、轉帳雙邊），除非單元測證明與 `catalog.ts`／產品投影位元級一致。 - Tool 名稱／input schema／scope 不變（FR-009）。

5. **R5 — 本機投影：一次掃描** — `getTanksWithBalances` 改為先掃 `transactions`（＋既有 `bankBillPayments` 規則）累加 `Map<fundingId, currency>`，再套到各資金位置。`getMonthProjection` 已是單次掃流水，僅確認不引入每箱再掃。數值鎖在既有 `projections`／store 測。

6. **R6 — 測與契約位置** — 共享增量＋keyset 測放 `functions/api/sync.api.test.ts`（已有 GET 裝置）。MCP 過濾測放 `functions/lib/mcp/catalog.test.ts`／`projections.test.ts`。本機一次掃描測延伸 `src/shared/model/finance` 既有投影測。

7. **Structure** — 熱路徑改 `functions/api/sync.ts`（或抽出 `#fn/syncPull` 以免單檔過大）；MCP 收窄既有 loader；前端只動純投影。不新增 API 路由。

## Consequences

- **Positive**: 先求 `accessible_ids`。**內容子表與容器列**：`IN (accessible) AND updated_at > since`。**成員名冊**（`ledger_members`／`portfolio_members`）：僅 `IN (accessible)`，不加 since（完整快照，仍可 keyset 分頁）。禁止 `OR member_join_matched` 讓內容表整本重拉。
- **Negative**: Items explicitly deferred in plan/research remain out of scope.
