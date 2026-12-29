# ADR 138: Passkey / WebAuthn 生物辨識免密碼登入與憑證管理

**Date**: 2026-12-16  
**Status**: Accepted  

## Context

`fin-tank` 為 Web SPA + Mobile PWA 個人與共享財務應用，原先僅支援 Email＋密碼登入（含邀請註冊、信箱驗證與忘記密碼重設）。使用者在手機 PWA 與桌機瀏覽器日常開帳時，希望使用 Face ID、Touch ID、Windows Hello 等裝置原生生物辨識一鍵登入，同時不破壞既有帳密復原管道與 `EmailInput` 自製網域後綴下拉互動，且必須在 Cloudflare Pages Functions + D1 環境下維持嚴格的抗釣魚與防重放安全控制。

## Decision

1. **採 `@simplewebauthn/server@14` + `@simplewebauthn/browser@14`（純 Web Crypto ESM）** — 零 Node.js 專用依賴，原生相容 `apps/web/wrangler.toml` 既有 `compatibility_date = "2024-01-01"` 與 Node Vitest harness，避免手寫 CBOR／COSE／DER 驗章邏輯帶來的安全風險。
2. **純增量 D1 Schema，保留 Email＋密碼為帳號生命週期與備援** — 新增 `user_passkeys`（獨立內部主鍵 `id` + `credential_id UNIQUE` + COSE Base64URL `public_key`）與 `webauthn_challenges`（5 分鐘 TTL），不更動既有 `users.password_hash`、`sessions` 與註冊／驗證／重設密碼流程；另備冪等增量遷移腳本 `sql/migrate_passkeys_138.sql` 供線上遠端 D1 執行。
3. **六項強制安全控制**：
   - **嚴格 RP ID／Origin 白名單**：正式環境強制讀取 `WEBAUTHN_RP_ID` 與逗號分隔 `WEBAUTHN_EXPECTED_ORIGINS`，未設定於非 `localhost` 網域一律回 `503`（絕不無條件信任 `Host`/`Origin`）；本地 fallback 僅允許 `localhost`（主動排除 `127.0.0.1`，因瀏覽器依 W3C WebAuthn 拒絕 IP 位址作為 RP ID）。
   - **原子單次消耗 Challenge**：寫入前清理過期列，驗證時以 `DELETE FROM webauthn_challenges WHERE id = ? AND kind = ? [AND user_id = ?] AND expires_at > ? RETURNING challenge` 單語句原子消耗，杜絕重放、過期與跨流程／跨帳號混用。
   - **強制使用者驗證（UV）**：註冊與登入皆要求 `userVerification: "required"`，後端確認 `requireUserVerification: true` 且 `userVerified === true`。
   - **未驗證信箱一致性封鎖**：Passkey 登入比照密碼登入檢查 `user.email_verified === 0`，統一回傳泛用 `401` 不洩漏帳號狀態。
   - **雲端同步金鑰安全 Counter 與並發更新保護**：允許同步型 Passkey（iCloud／Google／1Password）`0 → 0`，硬體金鑰 `storedCounter > 0` 時強制嚴格遞增；並於 `UPDATE user_passkeys ... WHERE id = ? AND (counter = 0 OR counter < ?)` 驗證 `meta.changes > 0` 後才發放 session，防止驗章途中憑證被刪除或並發倒退。
   - **IP 獨立限流與 IDOR 隔離**：於 `authRateLimit.ts` 新增 `authIpAttemptAllowed`（`passkey_login` 每 IP 15 分鐘 60 次）避免 Discoverable 無 Email 登入共用空白 email bucket 形成全域 DoS；`GET /api/auth/passkeys` 僅投影 6 個公開欄位；`DELETE /api/auth/passkeys/[id]` 強制 `WHERE id = ? AND user_id = ?` 並於 0 列受影響時回 `404`。
4. **顯式一鍵登入按鈕＋FSD 拆分（暫緩 Conditional UI）** — 新增 `apps/web/src/features/manage-passkeys/`（匯出 `PasskeyManager` 與 `PasskeyLoginButton`）。`LoginPage.tsx` 維持既有的 9 個 `useState` 不膨脹，並刻意不加 `autocomplete="username webauthn"`，避免與 `EmailInput` 自製網域鍵盤下拉衝突。設定頁沿用既有 `id: "password"` 分頁（標籤改為「密碼與安全」），保持 `?settings=password` 相容。
5. **雙層真密碼學自動化驗證** — 後端 `passkey.api.test.ts` 使用真實 Web Crypto P-256 ECDSA + CBOR 產生合法 attestation／assertion 驗證全部 6 項安全防線；前端 `e2e/passkey.spec.ts` 透過 Chromium CDP `WebAuthn.addVirtualAuthenticator`（`ctap2` / `internal` / residentKey / UV）於 `http://localhost:8788` 驗證完整註冊 → 登出 → 一鍵登入 → 更新最後使用 → 刪除 → 拒絕登入 → 帳密備援生命週期。

## Consequences

- **Positive**: Web 與手機 PWA 享有抗釣魚、免輸入 Email／密碼的一鍵生物辨識登入；完整涵蓋安全防線與真實虛擬驗證器 E2E；既有帳密與 `EmailInput` 零回歸。
- **Negative**: 正式上線前需一次性對遠端 D1 執行 `sql/migrate_passkeys_138.sql` 並於 Cloudflare Pages 設定 `WEBAUTHN_RP_ID` 與 `WEBAUTHN_EXPECTED_ORIGINS`；因 Public Suffix List 限制，`<hash>.fin-tank.pages.dev` 預覽網址與正式網域無法共用同一組 Passkey；Conditional UI（信箱欄自動帶出 Passkey）留待 v2 評估。
