# 048 fin-tank MCP Server 能力面（OAuth＋個人記帳）

Living spec for AI context. ADR: [docs/adr/048-mcp-server-surface.md](../docs/adr/048-mcp-server-surface.md)

## Overview & Requirements

為 AI 代理提供 **遠端 MCP** 入口：以 **OAuth 2.1（授權碼＋PKCE）** ＋ **至少一種自動 client 取得（優先 DCR；CIMD 可後補）** 完成可撤銷、可限範圍存取；同意頁綁定瀏覽器已登入帳號，**預設僅讀取**。v1 工具面為個人財務讀取加上**僅建立**個人支出／收入／轉帳（代理語意選 `category_id`，正數金額，必填日期，可選冪等鍵，方向由科目 type）。MCP 讀寫以 **D1** 為真相。寫入走 LWW，SPA 下次 pull 可見。v1 不設建立次數上限。

| ID | Requirement |
|----|-------------|
| FR-001 | System MUST 以 **OAuth** 作為 AI 代理存取 fin-tank 資料的授權方式；使用者須在可辨識的同意流程中明確授權後方可存取。 |
| FR-002 | System MUST 支援至少區分的授權範圍：**讀取個人財務**、**建立個人收支／轉帳**；代理不得在未獲對應範圍時執行該類操作。 |
| FR-003 | System MUST 允許使用者**撤銷**已授予某代理的授權；撤銷後該代理立即無法再查詢或寫入。 |
| FR-004 | System MUST 拒絕匿名、僅持有網站登入 cookie、或過期／撤銷後的憑證存取任何業務能力。 |
| FR-006 | System MUST 提供已授權使用者的**個人總覽摘要**查詢（淨資產口徑、本月收支摘要、近期流水摘要）。 |
| FR-007 | System MUST 提供**水箱清單與水位**查詢（含類型／行為相關資訊足以避免非法操作建議）。與 FR-010 可共用同一 `list_funding_locations` 工具；本條重點為**水位／行為旗標**（現況查詢）。 |
| FR-008 | System MUST 提供**個人流水**查詢，支援日期區間與合理分頁／筆數上限，排除已軟刪資料。 |
| FR-009 | System MUST 提供**月度統計**查詢（與產品月度試算口徑一致，含系統科目排除規則）。 |
| FR-010 | System MUST 提供**科目與水箱目錄**查詢，供代理解析使用者口語名稱。水箱側可與 FR-007 同一工具；本條重點為穩定 **id／顯示名**（記帳選取）；科目另以 `list_categories` 提供。 |
| FR-011 | System MUST 允許在具備寫入範圍的 OAuth 授權下，**僅建立**個人**支出／收入／轉帳**交易；欄位與業務規則對齊產品手動記帳。 |
| FR-012 | System MUST 在任何寫入前驗證授權範圍、必填欄位、參照完整性（水箱／科目存在且未刪）與金額合法性；失敗時不得部分寫入。 |
| FR-013 | System MUST NOT 在 v1 提供個人交易的**更新或刪除**（錯帳改由產品 UI 處理）。 |
| FR-014 | System MAY 於後續波次允許**更新或軟刪個人交易**（仍須 OAuth 寫入範圍）。 |
| FR-015 | System MAY 於後續提供**個人投資持倉／貸款只讀**查詢。 |
| FR-016 | 共享帳本成員讀取已由規格 121 提供（`finance:ledgers:read`），不併入 `finance:read`。 |
| FR-017 | System MUST 提供可發現的**能力目錄**，並對未開放能力回傳明確不支援。 |
| FR-018 | System MUST 對列表類查詢實作**分頁或硬上限**，避免一次匯出完整帳務歷史。 |
| FR-019 | System MUST NOT 開放：排程規則 CRUD、水箱／水箱類型／科目管理、註冊邀請管理、完整 JSON 備份匯出／還原、共享帳本的邀請／成員管理／支出改刪／結算入個人總帳（單筆新增見規格 121）、個人或共享投資買賣與資本帳戶變更、貸款建立／條件變更／提前清償、已產品移除的對帳單解析／語音草稿類能力。 |
| FR-020 | System MUST NOT 提供將共享帳本結算結果寫入個人總帳的能力（產品 L3 不做）。 |
| FR-021 | 所有金額呈現與寫入 MUST 遵守與產品相同的精度與幣別語意（不得因代理介面產生可觀察的金額誤差）。 |

**Success**: SC-001 新使用者（或測試人員）能在 **3 分鐘內**完成「對某代理的 OAuth 同意」並讓該代理成功讀到個人總覽；撤銷後 **1 分鐘內**驗證同一代理無法再讀取。; SC-002 在有效 OAuth 前提下，代理能於 **30 秒內**完成「總覽＋本月摘要＋最近至少 10 筆流水」所需資料取得。; SC-003 使用目錄＋建立交易能力，測試人員以口語場景（由代理語意選科）代記 **10 筆**常見收支／轉帳，**≥ 90%** 一次成功且金額／科目／水箱正確；其中科目對應錯誤屬代理選錯 id，不計為伺服器自動選科失敗。; SC-004 未授權、過期、已撤銷、或僅有讀取範圍的連線，對受保護操作的拒絕率為 **100%**，且回應不洩漏業務欄位內容。; SC-005 v1 能力目錄審查：寫入能力 **恰好**為「建立個人支出／收入／轉帳」；**0** 項改刪與 FR-019 排除項被誤開。; SC-006 隨機抽樣 **20 筆**經 MCP 建立的交易，在 SPA **完成同步 pull 後**與產品 UI 關鍵欄位 **100%** 一致。; SC-007 列表查詢未指定分頁時，單次回傳不超過文件化預設上限（建議 ≤ 50 筆），且可翻頁取得後續。

共享帳本的成員讀取與單筆新增已改由 [規格 121](121-mcp-shared-ledgers.md) 提供。個人工具與 `finance:read`、`finance:transactions:create` 不變。同意頁上這兩項預設不勾。不結算進個人水箱，也不開放邀請、成員管理、改刪或共享投資。

## Data Model

## Existing entities（沿用，MCP 讀／寫）
### User
- 既有 `users`；OAuth grant／token 皆綁 `user_id`。
### FundingLocation（產品「水箱」）
- 表：`funding_locations`（＋`tank_types`／`banks`）
- MCP 讀取：未刪列、水位由交易投影、類型行為旗標。
### Category / CategoryGroup
- 表：`categories`、`category_groups`
- MCP 讀取：目錄；建立交易時驗證 `category_id` 存在且未刪。
### Transaction（個人流水）
- 表：`transactions`
- **v1 MCP 僅 INSERT（建立）**；不提供 update／soft-delete tool
- 驗證規則（建立）：
  - `source_funding_id` 必填且屬於該 user、未刪
  - 轉帳：`dest_funding_id` 必填、不同於來源、未刪
  - 非轉帳：`category_id` 必填且未刪；`dest_funding_id` 為 null
  - `amount` 為有限數字；幣別預設 TWD；非 TWD 時 `exchange_rate` 須有效（對齊產品）
  - `date` 必填 `YYYY-MM-DD`；過去或今天（建議 Asia/Taipei）；未來拒
  - **禁止**設定會改變持倉的 `position_id`／`quantity`（v1 固定 null）
  - `kind` 預設 `cash`
  - 可選 `idempotency_key`（綁 user＋grant；有效窗內同 key＋同內容回傳既有列；同 key 不同內容→衝突）
- 寫入後：SPA sync pull 可見
### Instrument / Position（只讀輔助淨資產）
- v1 snapshot 可讀取以計算淨資產；**不**暴露獨立投資工具（後續波次）
### Session（網站）
- 既有 `sessions`；**僅**用於同意頁確認操作者身分，不可當作 MCP Bearer。
---
## New entities（OAuth）
### OAuthClient
經 **DCR**（或可選預註冊／除錯）寫入的代理客戶端；同意與 token 皆綁此列。
| Field | Notes |
|-------|--------|
| `client_id` | PK |
| `name` | 同意頁顯示名稱 |
| `redirect_uris` | JSON 陣列；精確比對 |
| `is_active` | 0／1 |
| `created_at` | epoch ms |
### OAuthAuthorizationCode
短命、單次授權碼。
| Field | Notes |
|-------|--------|
| `code_hash` | PK（只存 hash） |
| `client_id` | FK |
| `user_id` | FK |
| `redirect_uri` | 發行時鎖定 |
| `scopes` | 空白分隔字串 |
| `code_challenge` | PKCE S256 challenge |

## API Contracts

### Contract: MCP Tools（v1）

**Feature**: 048-mcp-server-surface  
**Transport**: Streamable HTTP at `/api/mcp`（精確路徑以實作為準，須與 PRM `resource` 一致）  
**Auth**: Bearer access token（見 [oauth.md](./oauth.md)）

## Tool catalog

未列出的能力不得註冊。`tools/list` 僅回傳下表。

---

### `get_personal_snapshot`

**Scope**: `finance:read`  
**Input**: `{}`（無必填）

**Output**（語意欄位）:

| Field | Meaning |
|-------|---------|
| `net_worth_twd` | 淨資產（水箱資產折台幣＋個人持倉市值；不含共享投資簿／不扣貸款） |
| `month` | 當月 `YYYY-MM`（伺服器或使用者慣用時區：建議 Asia/Taipei） |
| `month_income_twd` / `month_expense_twd` / `month_net_twd` | 月度日常收支試算口徑（不含系統科目與投資損益；`get_month_stats` 另含 `investment_pnl_twd`） |
| `recent_transactions` | 最近 N 筆摘要（建議 N=10），含 id／date／amount／category／funding |

---

### `list_funding_locations`

**Scope**: `finance:read`  
**Input**: 可選 `include_deleted`（預設 false）

**Output**: 陣列，每列至少：

| Field | Meaning |
|-------|---------|
| `id` | 穩定 id（寫入時必用） |
| `name` | 顯示名 |
| `currency` | |
| `balance_native` | 投影水位（原生幣；`credit_card` 省略此欄，因採銀行層級繳費 `pay-bank-bill`） |
| `balance_twd` | 可選折台幣（`credit_card` 省略此欄） |
| `kind` / type hints | 含 `can_payoff`、`can_use_for_investment` 等行為提示 |
| `bank_name` | 可選 |

---

### Contract: OAuth 2.1（AS）＋ Protected Resource Metadata

**Feature**: 048-mcp-server-surface  
**Audience**: MCP 客戶端、SPA 同意頁、RS（MCP）

## Discovery

### Protected Resource Metadata（RS）

`GET /.well-known/oauth-protected-resource`

```json
{
  "resource": "https://{host}/api/mcp",
  "authorization_servers": ["https://{host}"],
  "scopes_supported": [
    "finance:read",
    "finance:transactions:create"
  ],
  "bearer_methods_supported": ["header"]
}
```

### Authorization Server Metadata

`GET /.well-known/oauth-authorization-server`

至少包含：

| Field | Example / Notes |
|-------|-----------------|
| `issuer` | `https://{host}` |
| `authorization_endpoint` | `https://{host}/oauth/authorize`（瀏覽器頁）或 `…/api/oauth/authorize` 轉到 SPA |
| `token_endpoint` | `https://{host}/api/oauth/token` |
| `revocation_endpoint` | `https://{host}/api/oauth/revoke` |
| `code_challenge_methods_supported` | `["S256"]` |
| `scopes_supported` | 同上 |
| `grant_types_supported` | `authorization_code`、`refresh_token` |
| `token_endpoint_auth_methods_supported` | `none`（public clients） |

## Authorization request（瀏覽器）

```
GET /oauth/authorize?
  response_type=code
  &client_id={id}

## Architecture & ADR Link

遠端 MCP＋OAuth 落在既有 Pages／D1 堆疊；業務讀寫在 `#fn/mcp`，授權在 `#fn/oauth`；前端只負責同意與撤銷，不把 agent 憑證寫進 finance store。

Key decisions:
- **R1 — MCP 部署形態與傳輸**: 在 **同一 Cloudflare Pages 部署**上提供遠端 MCP 入口（建議路徑 `POST /api/mcp` 或規格相容的 Streamable HTTP 路徑），使用 **Streamable HTTP**（現行 MCP 遠端慣例），Bearer access token 驗證。
- **R2 — OAuth 角色分離（AS vs RS）**: 採 MCP 授權規格慣例： - **Authorization Server（AS）**: fin-tank 同站 `/api/oauth/*`＋`/.well-known/oauth-authorization-server`（或 OIDC discovery 其一） - **Resource Server（RS）**: MCP 端點；發布 `/.well-known/oauth-protected-resource`（RFC 9728），`authorization_servers` 指向本站 AS - 使用者身分確認：同意頁要求既有 **session cookie**（email／密碼登入）；**發行給代理的是 OAuth token，不是 session**
- **R3 — OAuth 授權流程細節**: - Grant: **Authorization Code + PKCE（S256）**（OAuth 2.1／MCP 對 public client 的要求） - Token: opaque 或隨機高熵字串存 D1（hash 存放；明文只回傳一次）；附 `expires_in`；支援 **refresh_token**（可選但建議，縮短 access 壽命） - Resource indicator（RFC 8707）：token 綁定 MCP resource（audience／resource = MCP 絕對 URL）；RS 拒絕 audience 不符的 token - Scopes（v1）: - `finance:read` — 個人總覽、水箱、流水、月統計、目錄 - `finance:transactions:create` — 建立個人支出／收入／轉帳 - Consent UI 必須明示兩個範圍；**預設僅勾選 read**；寫入須另勾；可只授予 read - **Revocation**: `token`／grant 撤銷 API＋設定頁列表；撤銷後立即失效 - Client 取得 v1: **至少一種**自動取得；**優先 DCR**；**CIMD 明確延後**（非 v1 必做；交付時另補合約）。MUST 文件化支援宿主矩陣。MAY 另保留預註冊作為進階／除錯。同意頁 MUST 顯示代理名稱、redirect 主機、將授權的 fin-tank 帳號。純手填 client_id 不得作為唯一路徑。
- **R4 — 業務讀取：D1 投影而非讀 LocalStorage**: MCP tool 在伺服端依 `user_id` **查詢 D1**，組裝個人狀態子集後計算： - 水箱水位／淨資產／月統計：對齊 `getTanksWithBalances`／`getMonthProjection`／淨資產口徑（含個人持倉市值；不含共享簿與貸款扣減） - 實作策略：在 `functions/lib/mcp/` 實作 **server-side loader＋投影**；優先抽出可共用的純函式（若 Workers 無法直接 import `@/shared/...`，則將必要純邏輯雙邊可測地放在 `#fn/mcp/projections` 並以測試對鎖前端口徑）
- **R5 — 業務寫入：建立交易＝LWW upsert**: `create_personal_transaction`（名稱見 contracts）驗證後，寫入 `transactions` 列，語意對齊 `applyPersonalCoreSyncPush` 的 transactions upsert（`user_id`＋`id`、LWW `updated_at`）。欄位： - 支出／收入：`source_funding_id`、`category_id`（必填）、輸入**正數** `amount`（寫入時依科目 `type` 轉成產品儲存語意）、`dest_funding_id = null`、`kind` 預設 `cash`；**禁止** `position_id`／數量變更 - **`date` 必填**（`YYYY-MM-DD`）；允許過去與今天（Asia/Taipei 日曆）；未來日期拒絕 - 語意選科在代理端；伺服器只驗證 id（可選單一精確名稱） - 轉帳：`dest_funding_id` 必填；科目規則對齊產品轉帳；金額為正數 - v1 不設建立次數上限 - 可選 `idempotency_key`：同一 user＋grant、相同 key 於有效窗內重送：內容相同 → 回傳既有交易；內容不同 → 衝突拒絕（不新建／不覆寫）；未帶 key 每次成功各建一筆 - 伺服端產生 UUID `id` 與 `updated_at`（冪等命中時沿用既有 id）；回傳 id 供代理確認 - SPA 透過既有 sync pull 看見新列
- **R6 — MCP Tools 清單（v1）**: 固定工具集合（見本 living spec API Contracts）： | Tool | Scope | 用途 | |------|-------|------| | `get_personal_snapshot` | read | 淨資產、本月摘要、近期流水摘要 | | `list_funding_locations` | read | 水箱／資金位置＋水位＋類型行為提示 | | `list_categories` | read | 科目／群組目錄 | | `list_transactions` | read | 分頁流水查詢 | | `get_month_stats` | read | 月度統計 | | `create_personal_transaction` | transactions:create | 建立支出／收入／轉帳 | 不註冊改刪、排程、管理類工具。共享帳本讀取與單筆新增見規格 121，不在本表。
- **R7 — 前端同意與撤銷 UX**: - 路由：`/oauth/authorize`（query：`client_id`、`redirect_uri`、`scope`、`state`、`code_challenge`…）；未登入先導向登入並 returnUrl 回來 - 設定：`features/manage-oauth-grants` 列表＋撤銷（設定 drawer／更多頁既有模式） - 文案繁中；明示範圍 - 同一 user＋client **再次同意**：以新 scopes **取代**既有有效 grant，作廢舊 token（含升級讀→寫）
- **R8 — 安全與預設上限**: - 無 Bearer → 401＋`WWW-Authenticate` 指向 PRM - Scope 不足 → 403，不洩漏資料 - `list_transactions` 預設 `limit=50`（max 100） - redirect_uri 驗證：DCR（或預註冊）文件／列中的 URI；同意頁顯示 redirect 主機；loopback／已知宿主 callback 依 MCP 慣例處理（CIMD 延後後再納入） - 授權碼單次使用、短 TTL（建議 ≤ 10 分鐘） - access token 短 TTL（建議 1h）＋ refresh - v1 **不**對 create transaction 設固定小時配額 - 建立交易：正數金額；非轉帳必填 category_id，方向由科目 type；語意選科在代理端

Full decision record: [docs/adr/048-mcp-server-surface.md](../docs/adr/048-mcp-server-surface.md).
