# ADR 151: Authentication 身分與憑證分表及 Cookie-Only Session 核心

**Date**: 2026-12-26  
**Status**: Accepted  

## Context

原本的帳號模型將 `password_hash` 直接放在 `users` 表（`NOT NULL`），密碼、Passkey 與信箱驗證各自呼叫 `createSession()`，`requireUser()` 同時接受 Cookie 與 `Authorization: Bearer` session token 且不重查帳號停用或信箱驗證狀態，Session 也僅有 30 天絕對期限而無閒置逾時。這使得後續接入 OpenID（`authn-oidc`）或支援無密碼帳號時會卡在 `users` schema 與分散的登入路徑。

依 [`specs/authn-rewrite.md`](../../specs/authn-rewrite.md) 拆刀策略，本 ADR 記錄第 1 刀 `151-authn-identity` 的核心架構定案；OpenID 登入與帳號連結留到第 2 刀 `authn-oidc`，裝置管理與完整 step-up／稽核留到第 3 刀 `authn-session-ops`。

## Decision

1. **帳號身分與憑證拆表，保留既有 `users.id`** —
   - `users` 移除 `password_hash`、新增 `status`（`'active' | 'disabled'`），僅存身分資料。
   - 新增選配的 `user_password_credentials(user_id PRIMARY KEY, password_hash, updated_at)`；無此列即為無密碼帳號。
   - 預先建立 `user_federated_identities` 並對 `(issuer, subject)` 設全域 `UNIQUE`，讓第 2 刀 `authn-oidc` 不需再動 `users`。
   - 遠端 D1 遷移（`sql/migrate_authn_identity_v1.sql`）採 in-place `ALTER TABLE users ADD COLUMN status ...` 與 `ALTER TABLE users DROP COLUMN password_hash`（先回填 `user_password_credentials`），避開遠端 D1 忽略 `PRAGMA foreign_keys = OFF` 導致 `DROP TABLE users` 失敗的風險。

2. **密碼雜湊改用 `node:crypto` `scrypt` 並透明升級舊 PBKDF2** —
   - Workers Web Crypto PBKDF2 上限為 100,000 次，低於 OWASP 建議；改於 `apps/web/wrangler.toml` 啟用 `nodejs_compat`（`compatibility_date = "2025-01-01"`），使用 `node:crypto` `scrypt`（`N=16384, r=8, p=1`，16-byte salt、32-byte key），無額外 WASM 打包負擔。
   - 保留舊 `pbkdf2$` 格式唯讀驗證，於密碼登入成功時透明重雜湊寫回 `scrypt`；驗證失敗仍執行固定成本 `DUMMY_PASSWORD_HASH` 防帳號列舉。
   - 無密碼、未驗證或已停用帳號不可透過 `forgot-password`／`reset-password` 靜默加上密碼或啟用帳號。

3. **集中 `issueSession()` 與 `authenticate()` 於 `#fn/authn`** —
   - 所有互動登入完成路徑（密碼、Passkey、信箱驗證）統一呼叫 `issueSession()`，內部強制驗證 `users.status = 'active'` 與 `users.email_verified = 1`。
   - `sessions` 升級記錄 `authenticated_at`、`last_seen_at`、`idle_expires_at`（14 天）、`expires_at`（30 天絕對上限）與 `device_summary`。
   - 所有受保護 Web API 經由 `#fn/auth` 的薄相容層 `requireUser()` 委派至 `authenticate()`，每次請求重查 `status = 'active'`、`email_verified = 1`、絕對與閒置期限；`last_seen_at` 與 `idle_expires_at` 採 5 分鐘節流寫入以減少 D1 寫入放大。

4. **Web API 改為純 HttpOnly Cookie，移除 Session Bearer 與 `X-Fin-Tank-Session`** —
   - 移除原生 App 遺留的 `Authorization: Bearer <session_token>` fallback 與 `X-Fin-Tank-Session: token` 明文回傳；Web Session 僅經由 `fin_tank_session` HttpOnly Cookie 傳遞。
   - MCP OAuth 2.1 Bearer token（`oauth_access_tokens`）與既有授權規則完全獨立，不受影響。

## Consequences

- **Positive**: 身分模型一次定型，支援無密碼與後續 OIDC 帳號而不必重拆 `users`；停用或取消驗證的帳號於下一次請求即刻失效；密碼雜湊達到記憶體困難度標準且現有使用者無感升級；移除非 Cookie session 通道縮小攻擊面。
- **Negative**: 遠端正式環境部署前需先手動對 D1 執行 `sql/migrate_authn_identity_v1.sql`（舊 session 會清空，使用者需重新登入一次），並確認 Cloudflare Pages production 已啟用 `nodejs_compat`。
