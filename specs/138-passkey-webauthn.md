# 138 Passkey / WebAuthn 生物辨識免密碼登入與憑證管理

Living spec. ADR [138](../docs/adr/138-passkey-webauthn.md)。

## 1. Overview & Requirements

為 `fin-tank`（Web SPA + Mobile PWA）提供抗釣魚的 Passkey / WebAuthn 生物辨識一鍵免密碼登入與憑證管理，同時完整保留既有 Email＋密碼登入、註冊邀請、信箱驗證與忘記密碼復原流程。

| ID | Requirement |
|----|-------------|
| FR-001 | 已登入使用者可在「設定 → 密碼與安全」註冊一組或多組 Discoverable Passkey（`residentKey: "required"`），裝置名稱選填（trim、上限 64 字元，空白預設 `"此裝置 Passkey"`） |
| FR-002 | 防止重複綁定相同憑證：註冊 options 帶入使用者既有 `excludeCredentials`，後端 `user_passkeys.credential_id UNIQUE` 重複時回 `409` |
| FR-003 | 註冊與登入皆要求使用者驗證（`userVerification: "required"`），後端驗證 `requireUserVerification: true` 且 `userVerified === true` |
| FR-004 | 未登入使用者於登入頁點「使用 Passkey 登入」無需輸入 Email 或密碼即可登入，核發與密碼登入完全相同的 `fin_tank_session` HttpOnly Cookie |
| FR-005 | 完整保留 Email＋密碼登入、邀請註冊、信箱驗證、重設密碼與 `EmailInput` 網域後綴鍵盤下拉流程不受影響（暫不啟用 Conditional UI） |
| FR-006 | 伺服器產製高熵、5 分鐘 TTL、單次消耗的 challenge（`DELETE ... RETURNING`），嚴格限定 `kind`（`register` / `login`）與註冊所屬 `user_id` |
| FR-007 | 嚴格比對 Relying Party ID 與 Origin 白名單（`WEBAUTHN_RP_ID`、`WEBAUTHN_EXPECTED_ORIGINS`）；未設定僅限 `localhost` 本地開發 fallback（拒絕 `127.0.0.1` 與未設定正式網域，回 `503`） |
| FR-008 | Passkey 登入比照密碼登入檢查 `users.email_verified !== 0`，未驗證帳號一律回傳泛用 `401` |
| FR-009 | 安全處理簽章計數器：允許雲端同步金鑰 `0 → 0`，硬體金鑰 `storedCounter > 0` 要求嚴格遞增，並於原子 `UPDATE ... WHERE id = ? AND (counter = 0 OR counter < ?)` 確認 `meta.changes > 0` 後才發放 session 並更新 `last_used_at` |
| FR-010 | 已登入使用者可檢視自身 Passkey（僅回傳公開欄位：名稱、建立時間、最後使用時間或「尚未使用」、「已同步」標記）並經確認後刪除；刪除強制 `WHERE id = ? AND user_id = ?`（跨帳號回 `404`） |
| FR-011 | 未登入 Passkey 登入端點套用 IP 維度限流（`authIpAttemptAllowed`，15 分鐘 60 次／IP），且每次建立 challenge 時自動清理過期列 |
| FR-012 | 前端以 `browserSupportsWebAuthn()` 偵測支援度：不支援時登入頁隱藏按鈕、設定頁顯示說明；使用者取消系統驗證彈窗（`NotAllowedError` / `AbortError` / `ERROR_CEREMONY_ABORTED`）時平靜處理不顯示紅字錯誤 |

## 2. Data Model

純增量 D1 兩張表，定義於 `sql/schema.sql`、`sql/schema_reset.sql` 與冪等增量遷移檔 `sql/migrate_passkeys_138.sql`：

### `user_passkeys`

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | `TEXT` | `PRIMARY KEY` | `pk_<16 hex>`（刪除路徑用內部 ID） |
| `user_id` | `TEXT` | `NOT NULL`, FK `users(id)` | 建有 `idx_user_passkeys_user` |
| `credential_id` | `TEXT` | `NOT NULL UNIQUE` | Base64URL WebAuthn credential ID |
| `public_key` | `TEXT` | `NOT NULL` | Base64URL COSE 公鑰位元組 |
| `counter` | `INTEGER` | `NOT NULL DEFAULT 0` | 最後驗證簽章計數器 |
| `transports` | `TEXT` | `NOT NULL DEFAULT '[]'` | JSON 字串陣列 |
| `device_type` | `TEXT` | `NOT NULL DEFAULT 'singleDevice'` | `'singleDevice'` \| `'multiDevice'` |
| `backed_up` | `INTEGER` | `NOT NULL DEFAULT 0` | `1` 表示雲端同步／備份 |
| `name` | `TEXT` | `NOT NULL` | 裝置名稱（trim、≤64 字元，預設 `"此裝置 Passkey"`） |
| `created_at` | `INTEGER` | `NOT NULL` | 建立毫秒時間戳 |
| `last_used_at` | `INTEGER` | `NULL` | 最近成功登入毫秒時間戳（未使用為 `NULL`） |

### `webauthn_challenges`

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | `TEXT` | `PRIMARY KEY` | `wac_<16 hex>` |
| `challenge` | `TEXT` | `NOT NULL` | Base64URL 隨機 challenge |
| `kind` | `TEXT` | `NOT NULL` | `'register'` \| `'login'` |
| `user_id` | `TEXT` | `NULL` | `register` 必填；`login` 為 `NULL` |
| `expires_at` | `INTEGER` | `NOT NULL` | `created_at + 300_000`；建有 `idx_webauthn_challenges_expires` |
| `created_at` | `INTEGER` | `NOT NULL` | 建立毫秒時間戳 |

## 3. API Contracts

Base path `/api/auth`；環境變數：`WEBAUTHN_RP_ID`、`WEBAUTHN_EXPECTED_ORIGINS`（逗號分隔）、選配 `WEBAUTHN_RP_NAME`（預設 `"Fin Tank"`）。

| Method | Path | Auth / Limit | Request / Response |
|--------|------|--------------|--------------------|
| `POST` | `/api/auth/passkey/register/options` | `requireUser` | Req: `{}` → `200` `{ challengeId, options }`（帶 `excludeCredentials`）；未設定非 localhost 回 `503` |
| `POST` | `/api/auth/passkey/register/verify` | `requireUser` | Req: `{ challengeId, response, name? }` → `200` `{ passkey }`；過期/失敗 `400`、重複 `409` |
| `POST` | `/api/auth/passkey/login/options` | Public + IP rate limit (`passkey_login`) | Req: `{}` → `200` `{ challengeId, options }`（`allowCredentials: []`）；超限 `429` |
| `POST` | `/api/auth/passkey/login/verify` | Public + IP rate limit (`passkey_login`) | Req: `{ challengeId, response }` → `200` `{ user }` + `Set-Cookie: fin_tank_session=...`；失敗/未驗證信箱/counter 倒退/中途刪除皆 `401` |
| `GET` | `/api/auth/passkeys` | `requireUser` | `200` `{ passkeys: [{ id, name, device_type, backed_up, created_at, last_used_at }] }`（依 `created_at DESC`） |
| `DELETE` | `/api/auth/passkeys/[id]` | `requireUser` | `200` `{ ok: true }`；不存在或非本人回 `404` |

## 4. Architecture & ADR Link

決策見 [ADR 138](../docs/adr/138-passkey-webauthn.md)。相關檔案：

- **SQL**: `sql/schema.sql`、`sql/schema_reset.sql`、`sql/migrate_passkeys_138.sql`
- **後端共用模組**: `apps/web/functions/lib/passkeys.ts`、`apps/web/functions/lib/authRateLimit.ts`（`authIpAttemptAllowed`）、`apps/web/functions/lib/schemas/auth.ts`
- **後端端點**: `apps/web/functions/api/auth/passkey/{register,login}/{options,verify}.ts`、`apps/web/functions/api/auth/passkeys.ts`、`apps/web/functions/api/auth/passkeys/[id].ts`
- **前端 API 與 FSD Slice**: `apps/web/src/shared/auth/passkeyApi.ts`、`apps/web/src/features/manage-passkeys/{index.ts,ui/PasskeyManager.tsx,ui/PasskeyLoginButton.tsx}`
- **頁面整合**: `apps/web/src/widgets/settings-drawer/ui/SettingsDrawer.tsx`（分頁 ID `password`、標籤「密碼與安全」）、`apps/web/src/pages/login/ui/LoginPage.tsx`（維持 9 個 `useState`）
- **測試**: `apps/web/functions/api/passkey.api.test.ts`（真 Web Crypto ES256 安全測試）、`apps/web/src/features/manage-passkeys/ui/{PasskeyManager,PasskeyLoginButton}.test.tsx`、`apps/web/e2e/passkey.spec.ts`（Chromium CDP 虛擬驗證器完整生命週期 E2E）
