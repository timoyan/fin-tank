# ADR 048: fin-tank MCP Server 能力面（OAuth＋個人記帳）

**Date**: 2026-09-27
**Status**: Accepted

## Context

為 AI 代理提供 **遠端 MCP** 入口：以 **OAuth 2.1（授權碼＋PKCE）** ＋ **至少一種自動 client 取得（優先 DCR；CIMD 可後補）** 完成可撤銷、可限範圍存取；同意頁綁定瀏覽器已登入帳號，**預設僅讀取**。v1 工具面為個人財務讀取加上**僅建立**個人支出／收入／轉帳（代理語意選 `category_id`，正數金額，必填日期，可選冪等鍵，方向由科目 type）。MCP 讀寫以 **D1** 為真相。寫入走 LWW，SPA 下次 pull 可見。v1 不設建立次數上限。

## Decision

1. **R1 — MCP 部署形態與傳輸** — 在 **同一 Cloudflare Pages 部署**上提供遠端 MCP 入口（建議路徑 `POST /api/mcp` 或規格相容的 Streamable HTTP 路徑），使用 **Streamable HTTP**（現行 MCP 遠端慣例），Bearer access token 驗證。

2. **R2 — OAuth 角色分離（AS vs RS）** — 採 MCP 授權規格慣例： - **Authorization Server（AS）**: fin-tank 同站 `/api/oauth/*`＋`/.well-known/oauth-authorization-server`（或 OIDC discovery 其一） - **Resource Server（RS）**: MCP 端點；發布 `/.well-known/oauth-protected-resource`（RFC 9728），`authorization_servers` 指向本站 AS - 使用者身分確認：同意頁要求既有 **session cookie**（email／密碼登入）；**發行給代理的是 OAuth token，不是 session**

3. **R3 — OAuth 授權流程細節** — - Grant: **Authorization Code + PKCE（S256）**（OAuth 2.1／MCP 對 public client 的要求） - Token: opaque 或隨機高熵字串存 D1（hash 存放；明文只回傳一次）；附 `expires_in`；支援 **refresh_token**（可選但建議，縮短 access 壽命） - Resource indicator（RFC 8707）：token 綁定 MCP resource（audience／resource = MCP 絕對 URL）；RS 拒絕 audience 不符的 token - Scopes（v1）: - `finance:read` — 個人總覽、水箱、流水、月統計、目錄 - `finance:transactions:create` — 建立個人支出／收入／轉帳 - Consent UI 必須明示兩個範圍；**預設僅勾選 read**；寫入須另勾；可只授予 read - **Revocation**: `token`／grant 撤銷 API＋設定頁列表；撤銷後立即失效 - Client 取得 v1: **至少一種**自動取得；**優先 DCR**；**CIMD 明確延後**（非 v1 必做；交付時另補合約）。MUST 文件化支援宿主矩陣。MAY 另保留預註冊作為進階／除錯。同意頁 MUST 顯示代理名稱、redirect 主機、將授權的 fin-tank 帳號。純手填 client_id 不得作為唯一路徑。

4. **R4 — 業務讀取：D1 投影而非讀 LocalStorage** — MCP tool 在伺服端依 `user_id` **查詢 D1**，組裝個人狀態子集後計算： - 水箱水位／淨資產／月統計：對齊 `getTanksWithBalances`／`getMonthProjection`／淨資產口徑（含個人持倉市值；不含共享簿與貸款扣減） - 實作策略：在 `functions/lib/mcp/` 實作 **server-side loader＋投影**；優先抽出可共用的純函式（若 Workers 無法直接 import `@/shared/...`，則將必要純邏輯雙邊可測地放在 `#fn/mcp/projections` 並以測試對鎖前端口徑）

5. **R5 — 業務寫入：建立交易＝LWW upsert** — `create_personal_transaction`（名稱見 contracts）驗證後，寫入 `transactions` 列，語意對齊 `applyPersonalCoreSyncPush` 的 transactions upsert（`user_id`＋`id`、LWW `updated_at`）。欄位： - 支出／收入：`source_funding_id`、`category_id`（必填）、輸入**正數** `amount`（寫入時依科目 `type` 轉成產品儲存語意）、`dest_funding_id = null`、`kind` 預設 `cash`；**禁止** `position_id`／數量變更 - **`date` 必填**（`YYYY-MM-DD`）；允許過去與今天（Asia/Taipei 日曆）；未來日期拒絕 - 語意選科在代理端；伺服器只驗證 id（可選單一精確名稱） - 轉帳：`dest_funding_id` 必填；科目規則對齊產品轉帳；金額為正數 - v1 不設建立次數上限 - 可選 `idempotency_key`：同一 user＋grant、相同 key 於有效窗內重送：內容相同 → 回傳既有交易；內容不同 → 衝突拒絕（不新建／不覆寫）；未帶 key 每次成功各建一筆 - 伺服端產生 UUID `id` 與 `updated_at`（冪等命中時沿用既有 id）；回傳 id 供代理確認 - SPA 透過既有 sync pull 看見新列

6. **R6 — MCP Tools 清單（v1）** — 固定工具集合（詳 [living spec 048](../../specs/048-mcp-server-surface.md)）： `get_personal_snapshot`、`list_funding_locations`、`list_categories`、`list_transactions`、`get_month_stats`（read）；`create_personal_transaction`（transactions:create）。不註冊改刪、共享、排程、管理類工具。（規格 121 另開共享帳本讀取與單筆新增；此段仍是當初的個人工具決策。）

7. **R7 — 前端同意與撤銷 UX** — - 路由：`/oauth/authorize`（query：`client_id`、`redirect_uri`、`scope`、`state`、`code_challenge`…）；未登入先導向登入並 returnUrl 回來 - 設定：`features/manage-oauth-grants` 列表＋撤銷（設定 drawer／更多頁既有模式） - 文案繁中；明示範圍 - 同一 user＋client **再次同意**：以新 scopes **取代**既有有效 grant，作廢舊 token（含升級讀→寫）

8. **R8 — 安全與預設上限** — - 無 Bearer → 401＋`WWW-Authenticate` 指向 PRM - Scope 不足 → 403，不洩漏資料 - `list_transactions` 預設 `limit=50`（max 100） - redirect_uri 驗證：DCR（或預註冊）文件／列中的 URI；同意頁顯示 redirect 主機；loopback／已知宿主 callback 依 MCP 慣例處理（CIMD 延後後再納入） - 授權碼單次使用、短 TTL（建議 ≤ 10 分鐘） - access token 短 TTL（建議 1h）＋ refresh - v1 **不**對 create transaction 設固定小時配額 - 建立交易：正數金額；非轉帳必填 category_id，方向由科目 type；語意選科在代理端

9. **Structure** — 遠端 MCP＋OAuth 落在既有 Pages／D1 堆疊；業務讀寫在 `#fn/mcp`，授權在 `#fn/oauth`；前端只負責同意與撤銷，不把 agent 憑證寫進 finance store。

## Consequences

- **Positive**: 在 **同一 Cloudflare Pages 部署**上提供遠端 MCP 入口（建議路徑 `POST /api/mcp` 或規格相容的 Streamable HTTP 路徑），使用 **Streamable HTTP**（現行 MCP 遠端慣例），Bearer access token 驗證。
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
