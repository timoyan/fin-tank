# ADR 152: OpenID Connect Relying Party、帳號連結與 Step-Up 驗證（`152-authn-oidc`）

- **Status**: Accepted
- **Date**: 2026-12-26
- **Feature Spec**: [`specs/152-authn-oidc.md`](../../specs/152-authn-oidc.md)
- **Parent Architecture**: [`specs/authn-rewrite.md`](../../specs/authn-rewrite.md)（Slice 2 of 3）

## Context

完成 Slice 1（`151-authn-identity`）將帳號身分與憑證分表後，需要導入外部 OpenID Connect 登入與設定頁綁定，同時確保安全邊界：不信任未驗證 email、不對已驗證帳號自動合併、不讓被偷的 session 靜默綁定外部身分、避免解除最後一種登入方式導致帳號鎖死，且不依賴外部託管 IdP 取代本站 D1 session。

## Decisions

1. **OIDC Relying Party 採用 `openid-client` v6（含強制 Non-Repudiation）**
   - 直接依賴 `openid-client` v6（基於 Web Crypto + Fetch，支援 Cloudflare Workers），封裝於 `#fn/authn/oidc/client.ts`。
   - 啟用 module-scope discovery `Configuration` 快取（失敗時自動清除）並強制套用 `enableNonRepudiationChecks(config)`，即使 ID token 來自 TLS token endpoint 仍驗證 JWKS 簽章。
   - 嚴格要求 `claims.email_verified === true`（僅接受布林 `true`），驗證完成後立刻丟棄 IdP access／refresh token。
2. **靜態伺服器端 Provider 允許清單（Google 優先）**
   - `providers.ts` 僅允許靜態清單內的 issuer（第一期為 `google` → `https://accounts.google.com`），禁止使用者自填 discovery URL；環境變數缺漏時自動隱藏 UI 按鈕並於端點回 `503`。
3. **瀏覽器綁定、單次消耗的 `oidc_login_states` 與 `oidc_pending_links`**
   - 授權流程的 `state`、`nonce`、PKCE verifier 與雜湊後的 `invite_token` 存入 D1 `oidc_login_states`（10 分鐘 TTL），並綁定 HttpOnly `fin_tank_oidc_state` cookie；`redirect_to` 以 `new URL` 嚴格驗證同源相對路徑並拒絕 `\` 與控制字元。
   - 已驗證帳號撞號與設定頁異信箱綁定皆透過 HttpOnly `fin_tank_oidc_pending` cookie 綁定 `oidc_pending_links`（10 分鐘、單次消耗）；已驗證撞號必須先以原方式登入同帳號才完成綁定，若不同使用者於同瀏覽器登入則直接作廢該 pending link。
4. **D1 原子未驗證空殼接管與 1 小時未驗證註冊過期**
   - 未驗證帳號（`email_verified = 0`）超過 1 小時即於登入／註冊／驗證信碰撞前以單一 `db.batch()` 清除子表與 `users`（保留 `registration_invites` 消耗紀錄）。
   - 未過期未驗證空殼接管於單一 `db.batch()` 內對所有語句加上 `EXISTS (SELECT 1 FROM users WHERE id = ? AND email_verified = 0 AND status = 'active')` 保護，原子清除舊密碼／Passkey／驗證 token／sessions、重設 `nickname`、寫入 `user_federated_identities`（`ON CONFLICT(issuer, subject) DO NOTHING`）並設 `email_verified = 1`；若併發已被驗證則回退至已驗證撞號流程。
5. **10 分鐘 Step-Up 與單句原子防鎖死**
   - 設定頁綁定 OIDC 需 `sessions.authenticated_at` 位於 10 分鐘內（於 `start`、`callback` 與 `pending-link/confirm` 皆複查），逾時支援密碼（userId＋IP 雙重限流）、Passkey（沿用 `webauthn_challenges` `kind='login'` 並綁定 `user_id`，免改既有表 CHECK 約束）或已綁定 OIDC（帶 `prompt=login`、`max_age=0` 並驗證 `auth_time`）重新驗證。
   - 解除 OIDC 綁定與刪除 Passkey 皆採單句原子條件 `DELETE` 確認剩餘登入方式 `> 1`（否則回 `409`），並在綁定／解綁成功後呼叫 `destroyOtherSessions`。

## Consequences

- **Positive**: 一次完成通用 OIDC RP（Google 優先）、無密碼帳號 onboarding、安全撞號處理、防鎖死與 step-up 基礎設施；日後新增 Apple／Microsoft 僅需擴充靜態允許清單與環境變數；`sql/migrate_authn_oidc_v1.sql` 為純增量 `CREATE TABLE IF NOT EXISTS`，對遠端 D1 零破壞性。
- **Negative / Trade-offs**: 正式環境啟用 Google 登入前須一次性執行 `sql/migrate_authn_oidc_v1.sql` 並於 Cloudflare Pages 設定 `OIDC_GOOGLE_CLIENT_ID`／`OIDC_GOOGLE_CLIENT_SECRET`；裝置列表、全域 CSRF `Origin` 與 `auth_audit_events` 留待 Slice 3（`authn-session-ops`）。
