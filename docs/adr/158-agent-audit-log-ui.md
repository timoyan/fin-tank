# ADR 158: 外部 Agent（MCP）授權稽核紀錄 UI（Agent Authorization Audit Log UI）

- **Status**: Accepted
- **Date**: 2026-12-27
- **Spec**: [specs/158-agent-audit-log-ui.md](../../specs/158-agent-audit-log-ui.md)

## Context

`156-agent-grant-hardening` 已將外部 MCP Agent 寫入決策與全站授權拒絕事件寫入 D1 `authz_audit_events`（保留 90 天），但使用者尚未能在前端檢視紀錄；串接 Gemini Connector 等外部 MCP 後，需要能直接在設定頁監控外部代理的操作與被拒原因。

## Decisions

1. **新增 `GET /api/oauth/audit-events` 並以 `agent.grant.manage` 保護（零 D1 異動）**
   - 沿用既有的 `authz_audit_events` 表與索引（`idx_authz_audit_user_time`、`idx_authz_audit_grant_time`），無需任何 schema migration。
   - 透過 `requireSessionCapability(request, env, "agent.grant.manage")` 強制僅接受真人登入 `fin_tank_session` HttpOnly Cookie，拒絕未登入與外部 MCP OAuth Bearer token（`401`）。
   - 支援 `decision`（`"allow" | "deny"`，非法回 `400`）、`grant_id` 與 `limit`（夾限 `1..100`，預設 `50`）查詢參數。

2. **分批查詢與嚴格權限驗證之名稱解析（`#fn/authz/audit`）**
   - `listAuthzAuditEvents` 一律以 `WHERE user_id = ?` 隔離，再對出現的 `grant_id` 與 `resource_id` 進行批次名稱補全（`ENRICH_CHUNK_SIZE = 80`，使每條 SQL bind 參數上限 ≤ 82，避免超過 Cloudflare D1 單條 100 參數上限）。
   - `client_name`／`grant_revoked` 僅查本人 `oauth_grants`；`resource_label` 僅在本人擁有或為有效成員（含舊版 owner-only `ledgers`／`portfolio_books`：`user_id = ? OR EXISTS (...)` 且 `is_deleted = 0`）時回傳名稱，否則回傳 `null`，避免洩漏非本人或已移除資源名稱。

3. **掛載於「設定 → AI 代理」並重用既有元件與 Design Tokens**
   - 於 `features/manage-oauth-grants/ui/AgentAuditLog.tsx` 實作唯讀活動紀錄區塊，掛載於 `OAuthGrantsPanel` 下方（桌機 `/settings` 與手機 `/more?tab=settings` 同步呈現），直接接收 `grants` prop 避免重複請求並保持撤銷後篩選選項連續性。
   - 全數使用 `--ft-*` token、`AppSelect`、`.ft-btn` 與 `--ft-touch-min`（零裸色、零 Tailwind 類別、5 個 `useState`），以 `requestIdRef` 與 `mountedRef` 防止快速切換篩選的競態覆寫，並對 12 項 `Capability` 與 9 項 `AuthzDenyReason` 提供完整繁中標籤與未知代碼安全回退。

## Consequences

- **優點**：零資料庫異動即可監控外部 MCP 寫入與拒絕紀錄；D1 分批查詢保證 `limit=100` 極端情況不爆參數上限；權限隔離與最小揭露一致。
- **取捨**：v1 顯示最新 50 筆（可由篩選縮小範圍），不提供分頁游標或 CSV 匯出稽核日誌。
