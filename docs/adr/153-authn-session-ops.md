# ADR 153: 工作階段管理、全域 Step-Up、CSRF Origin 防護與安全稽核日誌（`153-authn-session-ops`）

- **Status**: Accepted
- **Date**: 2026-12-26
- **Feature Spec**: [`specs/153-authn-session-ops.md`](../../specs/153-authn-session-ops.md)
- **Parent Architecture**: [`specs/authn-rewrite.md`](../../specs/authn-rewrite.md)（Slice 3 of 3）

## Context

完成 Slice 1（`151-authn-identity`）與 Slice 2（`152-authn-oidc`）後，認證重寫仍缺最後一塊營運與縱深防禦拼圖：使用者無法在設定頁檢視或遠端撤銷已登入裝置、多數高風險操作（CSV 匯出、新增密碼、新增／刪除 Passkey、解除 OIDC、變更信箱、批次撤銷全部 MCP Agent）尚未統一套用 10 分鐘 step-up 驗證與其他裝置 session 撤銷、缺少針對 cookie 狀態變更請求的全域 CSRF `Origin` 防護，也尚無安全稽核紀錄（`auth_audit_events`）。

## Decisions

1. **全域 CSRF `Origin`／`Referer` 防護置於 `/api/_middleware.ts`**
   - 於 `apps/web/functions/api/_middleware.ts` 呼叫純函式 `verifyCsrfOrigin()`（`#fn/authn/csrf`），在進入任何 `/api/*` handler 前統一攔截。
   - 僅對同時滿足「狀態變更方法（`POST`／`PUT`／`PATCH`／`DELETE`）」且「帶有 `fin_tank_session` cookie」的請求強制比對同源，確保唯讀請求（`GET`／`HEAD`／`OPTIONS`）、Bearer 認證的 MCP／OAuth API 與未登入公開端點零影響。
   - 合法來源集合僅由請求 `url.origin`、`X-Forwarded-Proto` + `Host` 與可選 `PUBLIC_APP_ORIGIN` 構成，明確**不信任**可由客戶端偽造的 `X-Forwarded-Host`，並拒絕 `Origin: null` 及同時缺漏 `Origin`／`Referer` 的請求（回 `403 csrf_origin_mismatch`）。
2. **將 `StepUpModal` 提升至 `shared/auth/` 以維持 FSD 邊界**
   - `StepUpModal` 原位於 `features/manage-oidc`，因其本身僅依賴 `@/shared/*`，提升至 `apps/web/src/shared/auth/StepUpModal.tsx`（並自 `features/manage-oidc/index.ts` re-export），讓 `export-csv`、`manage-oidc`、`manage-passkeys`、`manage-sessions` 與 `manage-oauth-grants` 皆可直接共用而不違反 FSD 同層禁止互引規則。
   - 後端統一以 `requireStepUp(principal)` 回傳 `403 { error, code: "step_up_required" }`；OIDC `step_up` 成功後保留已淨化的 `loginState.redirect_to` 並附加 `oidc_step_up=ok`，確保從 CSV 匯出或 Agent 分頁觸發驗證後回到正確分頁。
3. **獨立 `email_change_tokens` 與防競爭原子確認流程**
   - 新增 `email_change_tokens`（SHA-256 雜湊 token、1 小時 TTL、單次消耗），申請變更需先通過 step-up 且不立即覆寫 `users.email`。
   - 確認端點（`POST /api/auth/email-change/confirm`）先以單一 `db.batch()` 原子消耗 token（`used_at IS NULL AND expires_at > now`）並更新 `users.email`（同時複檢 `status = 'active' AND email_verified = 1`），**僅在兩筆皆回報 `meta.changes === 1` 後**才撤銷其他或全部 sessions，避免併發／重放請求誤清有效 session；前端 `App.tsx` 於已登入與未登入（跨瀏覽器點擊連結）分支皆顯示確認橫幅並刷新使用者資料。
4. **無密碼帳號獨立 `POST /api/auth/password/add` 與全面其他裝置撤銷**
   - 保留 `change-password` 與 `forgot-password` 不得替無密碼帳號靜默設密碼的安全約束；改以受 step-up 保護的 `POST /api/auth/password/add`（已有密碼回 `409`）提供顯式新增密碼入口。
   - 新增密碼、新增／刪除 Passkey、綁定／解綁 OIDC 與完成信箱變更後一律撤銷其他有效 sessions；批次撤銷外部 MCP Agent（`POST /api/oauth/grants/revoke-all`）於單一 `db.batch()` 內同時作廢 `oauth_grants`、`oauth_access_tokens` 與 `oauth_refresh_tokens`。
5. **白名單化、Best-Effort 的安全稽核日誌（`auth_audit_events`）**
   - `recordAuthAuditEvent()` 以 `try/catch` 保護不中斷主流程，並對 `metadata_json` 套用嚴格 key 白名單（`provider`、`method`、`reason`、`target_session_id`、`passkey_name`、`revoked_count`、`new_email_domain`），杜絕明文密碼、雜湊、session token 或驗證 token 寫入，並於寫入時機會性清理超過 90 天之舊紀錄；使用者可透過 `GET /api/auth/audit-events` 查閱自身最近 50 筆安全活動。

## Consequences

- **Positive**: 完成 [`specs/authn-rewrite.md`](../../specs/authn-rewrite.md) 全部三刀（`151` + `152` + `153`），補齊裝置管理、全域 CSRF 防護、全高風險操作 step-up 與自助稽核日誌；`sql/migrate_authn_session_ops_v1.sql` 為純增量建表，對遠端 D1 零破壞性。
- **Negative / Trade-offs**: 合併上線前須對遠端 D1 執行一次性 `sql/migrate_authn_session_ops_v1.sql`；Authorization 層重寫（`authorize()`／capability／MCP scope）維持另刀規劃，不與本刀混改。
