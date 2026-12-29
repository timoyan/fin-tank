# 060 遠端帳本讀取增量與查詢效率

Living spec for AI context. ADR: [docs/adr/060-optimize-sql-reads.md](../docs/adr/060-optimize-sql-reads.md)

## Overview & Requirements

在 **038 分塊同步已存在**的前提下，修正共享 GET 增量（成員不再整本重拉、他人新列仍可見）、以 **keyset** 取代 OFFSET 續傳、補齊對齊讀法的 D1 索引、收窄 MCP 水位查詢、本機水位改一次掃描。不新增同步通道、不改 LWW、不改 MCP tool 面。

| ID | Requirement |
|----|-------------|
| FR-001 | 對使用者**可存取**的共享帳本與共享投資簿，**內容列**（支出、科目、參與者、投資標的／持倉／事件／資本等）增量同步 MUST 以「該列變更時間晚於上次同步」為納入條件，**不得**僅因「目前使用者出現在成員名單」就回傳該本全部內容列。成員名冊（誰在這本裡）不在此條：名冊為可存取容器的完整快照，見實作合約。 |
| FR-002 | 增量同步 MUST 包含**他人**在該本寫入的內容列，且其變更時間晚於請求方上次同步（成員看得到同伴的新支出／事件）。 |
| FR-003 | 不可存取的帳本／投資簿 MUST 繼續不可見（與現況授權相同）。 |
| FR-004 | 個人範圍表的增量（已有「我的列＋變更時間」）MUST 保持；本功能不得讓個人增量退化成整表。 |
| FR-005 | 多頁同步 MUST 繼續支援單頁列數上限、尚未結束標記、以及客戶端接續拉取（038）。續傳標記 MUST 讓後端能從「上一頁最後一筆」接著取，而不是靠跳過前面已回傳的列數。 |
| FR-006 | 無法辨識的續傳標記 MUST 不造成漏列；允許從該次同步起點重拉並由合併去重。 |
| FR-007 | 軟刪列在同步中 MUST 仍只傳識別與刪除標記（038）。 |
| FR-008 | 授權代理取得的個人水位／淨資產／月統計 MUST 與產品在「僅遠端資料」下的口徑一致。計算水位時 MUST 排除已刪、以及依產品規則不影響水位的流水；這一版 MAY 將排除後的剩餘個人現金流水載入並依產品規則加總。MUST NOT 以「含已刪與不計水位列的完整歷史」為水位唯一輸入。 |
| FR-009 | 代理既有查詢能力（工具名稱、權限範圍、建立交易規則）MUST 保持；本功能只優化讀取，不擴寫入、不加改刪。 |
| FR-010 | 本機水位與指定月科目投影 MUST 與改動前同一輸入產生相同數字；純函式變更 MUST 有自動化測試鎖定。 |
| FR-011 | MUST NOT 新增平行同步通道或第二個本機財務狀態庫。 |
| FR-012 | 遠端讀取路徑的增量與分頁語意變更 MUST 有自動化測試（至少：成員增量含他人新列、非成員不可見、續傳不靠跳列數）。 |

**Success**: SC-001 在「成員已完整同步、同伴只新增 1 筆遠端**內容**列」的情況下，該成員下一次增量同步帶回的該本**內容**列數為個位數量級（含該新列），而不是該本歷史內容列數（成員名冊快照列數不計入此準則）。; SC-002 需要 10 頁以上才能拉完時，每一頁 MUST 用上一頁最後一筆的（變更時間, 列識別）接著取；產品路徑 MUST NOT 使用「跳過已回傳列數」的查詢。驗收以自動化測試斷言查詢不含該跳列語意，以及 `since=0` 且列數大於單頁上限時可多頁拉完且頁間識別不重疊（允許合約所述邊界）。不把牆鐘時間當 CI 閘道。; SC-003 個人流水達數千筆時，授權代理問淨資產／水位的結果與產品（僅遠端資料）一致；單次現況的水位計算不得把已刪或不計水位的流水當輸入。排除後對剩餘列加總視為這一版合格（不要求不載入剩餘清單）。; SC-004 本機水位與月報在既有測試資料上與改動前 100% 數值一致。; SC-005 未授權或非成員仍 0 筆共享資料外洩（與現況相同）。

## Data Model

本功能**不新增業務表**。變更為：同步續傳標記形狀、讀取謂詞、以及 D1 索引。
## Sync continuation token（v2）
客戶端欄位仍為 persist 的 `sync_cursor`（038）。後端詮釋改為 keyset。
| 欄位 | 意義 |
|------|------|
| `v` | 常數 `2`（缺省或非 2 視為無法辨識 → FR-006） |
| `i` | 目前 `QueryDef` 陣列索引（與 GET 組 queries 順序一致） |
| `u` | 上一頁最後一列 `updated_at`（number） |
| `id` | 上一頁最後一列的 **sort_key**（多數為列 `id`；`ledgerMembers`＝`ledger_id:user_id`；`portfolioMembers`＝`book_id:user_id`） |
序列化：compact JSON 或固定分隔字串（見本 living spec Contracts）。**v1** `"{i}:{offset}"` 不得當成 v2 的 offset 繼續跳列。
## Accessible shared containers
邏輯集合（每次 GET 從 D1 現算，不快取跨請求）：
- Ledgers: `{ id | ledgers.user_id = me }` ∪ `{ ledger_id | ledger_members.user_id = me }`
- Books: `{ id | portfolio_books.user_id = me }` ∪ `{ book_id | portfolio_members.user_id = me }`
子列可見 ⟺ `container_id` ∈ 上述集合。增量 ⟺ 可見 ∧ `updated_at > since`（`since` 為請求 `since` query，與 038 相同）。
## Incremental row
無新實體。謂詞：
- 個人表：`user_id = me AND updated_at > since`（不變）＋ keyset 若該表正在續傳。
- 共享**內容**表：`container ∈ accessible AND updated_at > since` ＋ keyset。
- 共享**名冊**（`ledger_members`／`portfolio_members`）：`container ∈ accessible`，**不加** since；仍 keyset 分頁。
軟刪：仍回 `{ id, is_deleted: 1, updated_at }`（038）。
## Indexes（schema）
在 `sql/schema.sql` 以 `CREATE INDEX IF NOT EXISTS` 宣告；另提供 `sql/migrate_sql_reads_060.sql` 供已存在的 D1。
**個人熱表** `(user_id, updated_at)`（已存在則省略）：
- `transactions` — 建議 `(user_id, updated_at, id)` 同時服務 sync keyset 與 MCP 列表前綴

## API Contracts

### Contract: MCP 個人讀取（060，不改 tool 面）

**Feature**: 060-optimize-sql-reads  
**Unchanged**: [048 mcp-tools.md](../../048-mcp-server-surface/contracts/mcp-tools.md) 的 tool 名稱、input／output 語意、OAuth scopes。

本合約只約束**讀取實作**不得違反 048 口徑，並滿足 060 FR-008。

## `list_funding_locations`／snapshot 水位

- 用於投影水位的流水 MUST 在 SQL 層排除 `is_deleted = 1`。
- MUST 排除產品 `affectsTankBalance === false` 的列（現行等同 skip `kind = realized`）；不得再 `SELECT` 該用戶全部流水再於 JS 丟棄刪除列作為**唯一**路徑。
- 投影公式 MUST 仍與 `#fn/mcp/catalog` `projectNativeBalances`／產品 `getTanksWithBalances` 語意一致（匯率、轉帳雙邊）。允許繼續用 JS 加總，但輸入列集須已過濾。
- `get_personal_snapshot` MUST NOT 為水位載入「僅 `user_id = ?`、無 `is_deleted`／`kind` 過濾」的全量流水。月統計可繼續用 `date LIKE month%`。測必須斷言水位 loader 的 SQL（或同等 spy）已過濾，不得用可跳過的「if still loads」。

## 仍禁止

- 新 tool、改 schema、讀共享簿、把貸款扣進淨資產。

## 測試鉤

`functions/lib/mcp/catalog.test.ts`、`functions/lib/mcp/projections.test.ts`（必做）：含已刪／`realized` 時水位不變；snapshot／funding 水位查詢不得對該用戶打未過濾全表流水。

### Contract: GET /api/sync 讀取語意（060）

**Feature**: 060-optimize-sql-reads  
**Extends**: [038](../../038-optimize-data-fetching/spec.md) 分塊（`since`、`scope`、`has_more`、`next_cursor`、單頁 ≤1000、軟刪縮欄）

Auth、POST push、LWW **不變**。產品用語「續傳標記」＝ query／JSON 的 `cursor`／`next_cursor` 與本機 `sync_cursor`。

## Query

| Param | 語意 |
|-------|------|
| `since` | 毫秒時間戳；**內容列**與個人表的增量下界（**不得**因成員身分忽略） |
| `scope` | `personal`／`ledgers`／`all`（既有） |
| `cursor` | 可選；v2 keyset，見下 |

## 兩類共享查詢（定案，無「若需」）

`accessible_ids(me)` = 擁有者容器 id ∪ 成員表上的容器 id。

### A. 內容列（增量）

表：`ledgers`、`ledger_expenses`、`ledger_categories`、`ledger_participants`、`portfolio_books`、`portfolio_instruments`、`portfolio_positions`、`portfolio_events`、`portfolio_capital_events`、`portfolio_participants`。

```text
container_id IN (accessible_ids(me)) AND updated_at > since
```

容器表（`ledgers`／`portfolio_books`）的 `container_id` 即該列 `id`。

**禁止**（現行，須刪）：

```text
(owner_match AND updated_at > since) OR member_join_matched
```

### B. 成員名冊（可存取容器的完整快照，不加 since）

表：`ledger_members`、`portfolio_members`。

```text
container_id IN (accessible_ids(me))
```

**不加** `updated_at > since`。名冊列數通常很小；加入／退出必須出現在下一次 pull。仍受單頁上限與 keyset 分頁（US2）。

個人表維持：

## Architecture & ADR Link

熱路徑改 `functions/api/sync.ts`（或抽出 `#fn/syncPull` 以免單檔過大）；MCP 收窄既有 loader；前端只動純投影。不新增 API 路由。

Key decisions:
- **R1 — 共享 pull：可存取集合 ∩ 增量時間**: 先求 `accessible_ids`。**內容子表與容器列**：`IN (accessible) AND updated_at > since`。**成員名冊**（`ledger_members`／`portfolio_members`）：僅 `IN (accessible)`，不加 since（完整快照，仍可 keyset 分頁）。禁止 `OR member_join_matched` 讓內容表整本重拉。
- **R2 — 分頁：keyset 取代 OFFSET**: `GET /api/sync` 每表 `ORDER BY updated_at ASC, sort_key ASC`（sort_key 見合約；現行只 `ORDER BY updated_at`，同秒多列順序不穩）。續傳標記帶「本表已看到的最後 `(updated_at, sort_key)`」。單頁上限維持 1000（038）。
- **R3 — 索引（對齊讀法，不掃全庫）**: | 讀法 | 索引 | |------|------| | 個人 sync `user_id + updated_at > since` | 熱表 `(user_id, updated_at)`（`bank_bill_payments` 已有則跳過） | | 共享子表 `container_id + updated_at` | `ledger_expenses(ledger_id, updated_at)`、`ledger_categories(ledger_id, updated_at)`、`portfolio_events(book_id, updated_at)` 等子表同級 | | MCP 月統計 `user_id + date LIKE` | `transactions(user_id, date)` | | MCP 列表／sync keyset | `transactions(user_id, updated_at, id)` 可與 sync 個人索引合併為一條複合（最左前綴仍服務 `updated_at > since`） | PK `(user_id, id)` **不夠**當增量索引（第二欄是 id 不是 updated_at）。
- **R4 — MCP 讀取：縮查詢，口徑不變**: - `listFundingLocations`：SQL 排除 `is_deleted=1` 與產品 `affectsTankBalance` 會跳過的 `kind`（至少 `realized`）；**保留**現有 JS `projectNativeBalances`（匯率／轉帳符號與 `currency.js` 必須同測）。 - `getPersonalSnapshot`：避免對同一用戶無篩選地載入全部流水超過一次；`getMonthStats` 已有月份 `LIKE`，可傳入已載入的 rates，不重打 `system_configs`。 - **不**在 SQL 裡重寫整套水位公式（外幣鎖定匯率、轉帳雙邊），除非單元測證明與 `catalog.ts`／產品投影位元級一致。 - Tool 名稱／input schema／scope 不變（FR-009）。
- **R5 — 本機投影：一次掃描**: `getTanksWithBalances` 改為先掃 `transactions`（＋既有 `bankBillPayments` 規則）累加 `Map<fundingId, currency>`，再套到各資金位置。`getMonthProjection` 已是單次掃流水，僅確認不引入每箱再掃。數值鎖在既有 `projections`／store 測。
- **R6 — 測與契約位置**: 共享增量＋keyset 測放 `functions/api/sync.api.test.ts`（已有 GET 裝置）。MCP 過濾測放 `functions/lib/mcp/catalog.test.ts`／`projections.test.ts`。本機一次掃描測延伸 `src/shared/model/finance` 既有投影測。

Full decision record: [docs/adr/060-optimize-sql-reads.md](../docs/adr/060-optimize-sql-reads.md).
