# Authorization 政策層重寫與 Agent 授權強化（審查稿）

**狀態：** 全部三刀已完成實作與收斂（2026-12-26）— 刀 1 [`154-authz-policy-kernel`](154-authz-policy-kernel.md)（[ADR 154](../docs/adr/154-authz-policy-kernel.md)）、刀 2 [`155-authz-handler-migration`](155-authz-handler-migration.md)（[ADR 155](../docs/adr/155-authz-handler-migration.md)）、刀 3 [`156-agent-grant-hardening`](156-agent-grant-hardening.md)（[ADR 156](../docs/adr/156-agent-grant-hardening.md)）。CIMD 維持延後選配。  
**日期：** 2026-12-26（原稿 2026-12-24）  
**已完成前提：** Authentication 完整重寫已依 [`specs/authn-rewrite.md`](authn-rewrite.md) 分三刀落地並上線：

- Slice 1 — [`specs/151-authn-identity.md`](151-authn-identity.md)（[ADR 151](../docs/adr/151-authn-identity.md)）：身分與憑證分表、`scrypt`、cookie-only `authenticate()`、`UserSessionPrincipal`、移除業務 API 之 session Bearer 與 `X-Fin-Tank-Session`、14 天閒置／30 天絕對期限。
- Slice 2 — [`specs/152-authn-oidc.md`](152-authn-oidc.md)（[ADR 152](../docs/adr/152-authn-oidc.md)）：OIDC Relying Party（Google）、`(issuer, subject)` 帳號連結、10 分鐘 Step-Up。
- Slice 3 — [`specs/153-authn-session-ops.md`](153-authn-session-ops.md)（[ADR 153](../docs/adr/153-authn-session-ops.md)）：裝置與工作階段管理、全域高風險操作 Step-Up（含 CSV 匯出、改信箱、撤銷全部 Agent）、全域 CSRF `Origin` 防護、`auth_audit_events` 認證稽核日誌。

**對照稿：**

- 第一刀最小收斂版見 [`specs/authz-policy-redesign.md`](authz-policy-redesign.md)（零 D1 schema 變更、行為不變）。
- AI／MCP 場景對照開源方案（OpenFGA／Cerbos／Cedar／MCP 授權規格）之缺口分析見 [`specs/authz-ai-oss-gaps.md`](authz-ai-oss-gaps.md)。

這份文件給人審閱用。通過後依第 7 節拆刀進入 Spec Kit（正式規格開在 `specs/<nnn>-…/`），本檔不取代 living spec。

---

## 1. 目前已經解決什麼，還剩什麼

Authentication（`apps/web/functions/lib/authn/`）已完成與業務解耦；現在剩下的是 **Authorization（授權層）與 OAuth AS／Agent 治理**，各入口的權限檢查仍分散在不同模組：


| 入口                                         | 現況                                                                                          | 缺口                                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| SPA 個人 API／sync／CSV                        | `authenticate()`／`requireUser` 取得 `UserSessionPrincipal`，再靠 `user_id` 過濾                    | 沒有統一 capability 目錄；權限語意散落在各 handler                                                                       |
| 共享帳本／投資簿 HTTP 與 sync                       | 呼叫 `canWriteSharedContainer`／`canManageInvites`                                             | HTTP、sync、MCP 各自呼叫，沒有統一政策入口                                                                               |
| 聊聊 `POST /api/chat`（含 `chat_event_drafts`） | 只驗證 session（`requireUser`）                                                                  | 沒有 capability 檢查；唯讀面比 MCP 寬（可讀持倉、貸款、退休、淨資產），草稿確認寫入也未登記 capability                                         |
| MCP `POST /api/mcp`                        | `requireBearer` 驗證 OAuth token + `requiredScopeForTool` + 共享寫入另外叫 `canWriteSharedContainer` | 與 `UserSessionPrincipal` 未組成共用 `Principal` 聯集；`tools/list` 固定回傳全部工具；scope 仍是帳號級，無法限縮特定帳本／水箱               |
| OAuth AS 與 Agent 稽核                        | 已有 OAuth 2.1 + PKCE + PRM + 單筆／全部撤銷；認證層已有 `auth_audit_events`                               | 缺 `oauth_grants.resource_constraints`、缺 `authz_audit_events`（MCP／共享授權稽核）、缺再次同意合併 scope、缺 MCP／DCR 限流與 CIMD |


目標：**所有入口沿用已落地的 `authn`，統一經過單一 `authorize(principal, capability, resource)` 判定。**

---

## 2. 建議結論

1. **沿用既有的 Authn 核心，不再重寫登入層。** `apps/web/functions/lib/authn/` 的 `UserSessionPrincipal`、`authenticate()`、`requireStepUp()`、CSRF middleware 與 `auth_audit_events` 維持不變。
2. **補齊統一 `Principal` 聯集，憑證不混用。** 在既有的 `user_session` 之外，把 `oauth_grant`、`invite_token`、`internal` 收進同一型別；MCP 只收 OAuth Bearer，SPA／聊聊只收 session cookie。
3. **Agent = 使用者委託。** 不把 Agent 做成可被邀請進共享帳本的獨立帳號；實付／分攤繼續綁真人 `user_id`。
4. **人類角色不重做全域 RBAC。** 個人資料維持本人；共享容器維持 `owner / editor / viewer`（[`writeAccess.ts`](../apps/web/functions/lib/sharing/writeAccess.ts)）。
5. **授權只留一個政策核心：** `apps/web/functions/lib/authz/` 的 `authorize(principal, capability, resource)`。
6. **分刀漸進落地：** 第一刀零 schema 異動先收斂 MCP／聊聊／sharing，第二刀遷移其餘 SPA handler，第三刀才加 `resource_constraints`、授權稽核、限流與 CIMD。
7. **不做：** 管理後台、家庭／共用日常總帳、把 Agent 邀進帳本、L3 結算進個人水箱、引入獨立 Zanzibar／OpenFGA 外部服務。

---

## 3. 目標架構

```mermaid
flowchart TD
  cookie[SessionCookie] --> authn["#fn/authn authenticate()"]
  bearer[OAuthBearer] --> oauthBearer["#fn/oauth requireBearer()"]
  authn --> principal[Principal]
  oauthBearer --> principal
  principal --> authz["#fn/authz authorize(principal, capability, resource)"]
  authz --> handlers["SPA / Sync / 聊聊 / MCP"]
  membership["D1 membership + oauth_grants"] --> authz
```

落點規範：

- Authn（已完成）：`apps/web/functions/lib/authn/`
- Authz（新增）：`apps/web/functions/lib/authz/`
- 不把政策放進 Zustand finance store；前端若需要只鏡像 capability 常數，真正 enforcement 全在後端。

---

## 4. Principal 契約（銜接既有 Authn）


| Principal      | 來源模組                          | 憑證                                 | 用途                                                                       |
| -------------- | ----------------------------- | ---------------------------------- | ------------------------------------------------------------------------ |
| `user_session` | `#fn/authn/authenticate`（已存在） | HttpOnly cookie `fin_tank_session` | SPA、聊聊、OAuth 同意頁、設定                                                      |
| `oauth_grant`  | `#fn/oauth/bearer`（補轉型）       | MCP OAuth access token             | 外部 Agent；綁 `userId + clientId + grantId + scopes + resourceConstraints?` |
| `invite_token` | `#fn/sharing`                 | 一次性邀請 token                        | 接受共享邀請（一次性，接受後只認 membership）                                             |
| `internal`     | `CRON_SECRET`                 | 內部排程密鑰                             | Cron 排程，不走使用者 capability                                                 |


憑證隔離規則（維持現行不可混用）：

- `/api/mcp` 收到 session cookie → 401
- 一般 `/api/*`（含 `/api/chat`、`/api/sync`）收到 MCP OAuth access token → 401

---

## 5. Authorization 核心設計

### 5.1 唯一決策函式

```ts
authorize(principal, capability, resource) -> Allow | Deny
```

固定決策順序：

1. **Principal 種類檢查**：該入口是否允許此種 Principal（例如 `account.*` 與 `agent.grant.manage` 永遠禁止 `oauth_grant`）。
2. **Capability 授予**：`user_session` 對產品能力預設擁有（高風險操作另配 `#fn/authn/stepUp`）；`oauth_grant` 依已授 scopes 對應 capability。
3. **資源邊界**：個人列檢查 `user_id`；共享列檢查 membership。
4. **共享寫入矩陣**：委派既有 [`canWriteSharedContainer`](../apps/web/functions/lib/sharing/writeAccess.ts) 與 `canManageInvites`（含關閉、暫停規則）。
5. **Grant 資源限縮**：若 `oauth_grant.resourceConstraints` 非空，與使用者實際可及資源取交集（第一刀恒為空＝不限縮）。
6. **高風險寫入保護**：（後續刀）需要人工確認或超過金額／頻率上限時拒絕或轉草稿。

拒絕語意維持現況，避免破壞前端與 MCP client：

- 未認證 → `401`
- MCP 缺 scope → `403` + `WWW-Authenticate`（`insufficient_scope`）
- 缺 Step-Up → `403` + `{ code: "step_up_required" }`（沿用 `153`）
- 非成員與不存在 → 共用「找不到」（不洩漏資源存在性）
- viewer 寫入 → 拒絕或 sync skip，與現況一致

### 5.2 Capability 目錄

Capability 是內部穩定字串，OAuth scope 只是對外別名。


| Capability                  | `user_session`   | OAuth Scope 別名                                  | 說明                           |
| --------------------------- | ---------------- | ----------------------------------------------- | ---------------------------- |
| `personal.read`             | 有                | `finance:read`                                  | 個人總覽、水箱、科目、流水、月／年報、支出日曆      |
| `personal.tx.write`         | 有                | `finance:transactions:create`                   | 建立個人流水（含聊聊草稿確認入帳）            |
| `personal.tx.update`        | 有                | 初期沿用 `finance:transactions:create`，後續可拆獨立 scope | 更新個人現金流水                     |
| `personal.categories.write` | 有                | `finance:categories:create`                     | 建立個人科目與群組                    |
| `ledger.read`               | 有                | `finance:ledgers:read`                          | 讀取自己參與的共享帳本                  |
| `ledger.expense.write`      | 有                | `finance:ledger-expenses:create`                | 在有寫入資格的共享帳本新增一筆（含聊聊草稿確認）     |
| `portfolio.read`            | 有                | 初期不對 MCP 開放                                     | 聊聊讀取個人／共享投資持倉、配息、貸款、退休、淨資產歷史 |
| `account.session`           | 有                | 無（永不授與 OAuth）                                   | 設定、註冊邀請、OAuth 同意頁            |
| `account.export`            | 有（需 Step-Up）     | 無                                               | 個人 CSV 匯出                    |
| `agent.grant.manage`        | 有（撤銷全部需 Step-Up） | 無                                               | 列出／撤銷自己的外部 Agent 授權          |


每個 MCP 工具、聊聊工具／草稿確認與 HTTP handler 都聲明所需 capability 與 resource 擷取方式。MCP `tools/list` 僅回傳該 `oauth_grant` 實際有權呼叫的工具；未授權直接呼叫仍回 `403`。

### 5.3 共享角色與 Owner 外部 MCP 開關

維持 `owner` / `editor` / `viewer` / `participant` 現有規則。Agent 呼叫共享能力時，先過 OAuth capability，再過**委託使用者本人**的 membership 與寫入矩陣。

**Owner 外部 MCP 控制**：共享帳本（與共享投資簿）由 `owner` 控制是否開放外部 MCP Agent 存取（`allow_mcp_access`，僅控管 `oauth_grant`，不影響真人於站內使用「聊聊」）：
- 刀 1（`154`）：`authorize()` 的共享資源參數即預留 `allowExternalAgent?: boolean`（預設 `true`），當 `principal.kind === "oauth_grant"` 且為 `false` 時直接拒絕並寫單元測試鎖定。
- 刀 3（`156`）：於 D1 新增 `allow_mcp_access` 欄位，提供僅限 `owner` 可切換的帳本設定開關，並將實際欄位值傳入 `authorize()`。

### 5.4 資源限縮（第三刀）

`oauth_grants.resource_constraints` 以 JSON 儲存，例如：

```json
{
  "ledgerIds": ["led_xxx"],
  "fundingIds": ["fund_xxx"]
}
```

- `null` 或省略 = 不限資源（完全相容現有帳號級 scope）。
- 非空時，`authorize()` 與使用者實際可及資源做交集。

---

## 6. 資料與稽核（與既有 `auth_audit_events` 分工）

Authentication 稽核表 `auth_audit_events` 已在 `153-authn-session-ops` 上線（記錄登入、OIDC、Passkey、裝置撤銷、改信箱、撤銷全部 Agent）。授權層後續新增（第三刀）：


| 表                     | 變更                             | 用途                                                                                                                         |
| --------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `oauth_grants`        | 新增 `resource_constraints TEXT` | 儲存單一 grant 的帳本／水箱限縮清單                                                                                                      |
| `ledgers` / `portfolio_books` | 新增 `allow_mcp_access INTEGER NOT NULL DEFAULT 1` | 由共享容器 `owner` 控制是否允許成員透過外部 MCP Agent 讀寫該容器（不影響站內「聊聊」）；關閉時所有 `oauth_grant` 存取一律拒絕 |
| `authz_audit_events`  | 新表                             | 記錄 Agent／高風險授權決策（`user_id`、`principal_kind`、`grant_id`、`capability`、`resource_type`、`resource_id`、`decision`、`created_at`） |
| `agent_write_intents` | 可選                             | 若未來開放高風險 MCP 寫入（刪除、大額），先存草稿待人工確認                                                                                           |


原則：MCP 寫入工具與所有拒絕（`deny`）必記；高頻唯讀查詢可抽樣或只記拒絕，避免膨脹 D1 寫入量。

---

## 7. 遷移順序與 Spec Kit 拆刀

Authentication（原刀 1 `authn-gateway`）已由 `151`–`153` 完成。剩餘工作拆為 3 個獨立 Spec Kit，每刀可單獨測試、review 與上線：


| 刀   | 建議 Feature                    | 範圍與產出                                                                                                                                                                 | Schema 異動    |
| --- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 1   | `154-authz-policy-kernel`     | 新增 `#fn/authz`（`Principal`、`Capability`、`authorize()`、scope↔capability 對照，並預留 `allowExternalAgent` 判斷）；將 **MCP**（含 `tools/list` 依 scope 過濾）、**聊聊**（讀工具 + 草稿確認）與 **sharing** 讀寫熱路徑收斂到同一核心；補齊政策矩陣測試 | 無            |
| 2   | `155-authz-handler-migration` | 其餘個人 SPA API、sync、CSV、設定頁 handler 統一改掛 capability 檢查，消除直呼舊閘道的分散邏輯                                                                                                     | 無            |
| 3   | `156-agent-grant-hardening`   | `oauth_grants.resource_constraints`（含同意頁挑選或 API 支援）、共享容器 Owner 外部 MCP 開關（`allow_mcp_access`）、`authz_audit_events`（至少記錄 MCP 寫入與所有拒絕）、OAuth 再次同意合併 scope、MCP／DCR 限流（CIMD 維持延後選配，待實際遇到僅支援 CIMD 之 client 再另刀補齊） | 增量 migration |


---

## 8. 憲法對齊


| 原則             | 本設計                                                              |
| -------------- | ---------------------------------------------------------------- |
| I 文件／CHANGELOG | 實際進 `main` 時記錄 CHANGELOG；本審查稿不改產品行為                              |
| II FSD／`#fn/`  | Authz 放 `apps/web/functions/lib/authz/`，不進 Zustand finance store |
| III 領域邊界       | 不把共享結算寫進個人水箱；Agent 不變成帳本成員                                       |
| V D1 為真相       | membership、grant、resource\_constraints、audit 皆以 D1 為真相           |
| VII 重大變更才停審    | 刀 1／刀 2 零 schema 變更；刀 3 涉及 D1 schema 變更，開 Spec Kit 前須確認          |


---

## 9. Review 結論（2026-12-26 定案）

1. **刀 1 範圍**：定案 — `154-authz-policy-kernel` 維持零 D1 schema 變更，先收斂 **MCP + 聊聊 + sharing**（其餘個人 SPA API 留刀 2 `155-authz-handler-migration`）。
2. **`tools/list` 過濾**：定案 — MCP `tools/list` 僅列出該 OAuth grant 已授權的工具（未授權直接呼叫仍回 `403` + `WWW-Authenticate`）。
3. **刀 3 優先級（`156-agent-grant-hardening`）**：定案 —
   - **必做**：`oauth_grants.resource_constraints`（資源級限縮）、共享帳本／投資簿 Owner 外部 MCP 開關（`allow_mcp_access`）、`authz_audit_events`（至少記錄 MCP 寫入與所有拒絕事件）、OAuth 再次同意合併 scope、MCP／DCR 限流。
   - **延後選配**：CIMD（待實際遇到強制要求 CIMD 的 MCP client 再另開一刀）。
4. **共享帳本外部 AI 控管**：定案 — 加上 `owner` 層級的 `allow_mcp_access` 開關（刀 1 先於 `authorize()` 預留 `allowExternalAgent` 判定規則與測試，刀 3 補 D1 欄位與 Owner 設定 UI；不影響真人站內「聊聊」）。

結論已寫入，可隨時啟動刀 1 `154-authz-policy-kernel` 的 Spec Kit（`specify → clarify → plan → tasks → analyze → implement`）。