# Authentication 完整重寫（總覽架構稿）

**狀態：** ✅ 已完成並上線（2026-12-26）。三刀 living spec 與 ADR 如下：
- Slice 1 — [`specs/151-authn-identity.md`](151-authn-identity.md)（[ADR 151](../docs/adr/151-authn-identity.md)）
- Slice 2 — [`specs/152-authn-oidc.md`](152-authn-oidc.md)（[ADR 152](../docs/adr/152-authn-oidc.md)）
- Slice 3 — [`specs/153-authn-session-ops.md`](153-authn-session-ops.md)（[ADR 153](../docs/adr/153-authn-session-ops.md)）

**原訂日期：** 2026-12-24  
**後續階段：** Authorization 政策層與 Agent 授權強化見 [`specs/authn-authz-rewrite.md`](authn-authz-rewrite.md)。  
**對照稿：**

- Authorization 重寫與 Agent 強化：[`specs/authn-authz-rewrite.md`](authn-authz-rewrite.md)
- 保守授權收斂（刀 1 參考）：[`specs/authz-policy-redesign.md`](authz-policy-redesign.md)
- AI 場景缺口：[`specs/authz-ai-oss-gaps.md`](authz-ai-oss-gaps.md)

本檔保留作為 Authentication 三刀重寫的總覽與決策脈絡；實際規格細節以 `151`–`153` living spec 與 ADR 為準。

---

## 1. 這次要解決什麼

目前只有一位使用者，可以接受重做 auth 表。目標是一次把 Authentication 定完整，之後接外部 OpenID 時不必再拆帳號模型。

現況能登入，但帳號與憑證綁在同一列，登入成功路徑也分散：

| 現況 | 問題 |
|------|------|
| [`users.password_hash`](../sql/schema.sql) `NOT NULL` | 帳號等於密碼。之後無法做無密碼或純 OpenID 帳號 |
| 身分鍵是 email | OpenID 的穩定鍵是 `(issuer, subject)`。email 可能改、可能未驗證、可能撞號 |
| 密碼、Passkey、信箱驗證各自 [`createSession`](../apps/web/functions/lib/auth.ts) | 驗證、限流、`email_verified` 容易再抄一份 |
| [`requireUser`](../apps/web/functions/lib/auth.ts) 同時接受 cookie 與 session Bearer | Expo 已移除；業務 API 仍留 session Bearer |
| `requireUser` 不重查帳號狀態 | 既有 session 不會因停用或未驗證被擋 |
| Session 只有絕對 30 天 | 沒有裝置列表、閒置逾時、單裝置撤銷 |
| 無登入稽核 | 看不到誰在何時用哪種方式登入或綁定 |

Authentication 回答「你是誰、憑證是否有效、如何取得與維持 session」。  
Authorization 回答「你能對哪個資源做什麼」。本檔只定前者。

---

## 2. 建議結論

1. **本站自建完整 Authentication。** 不導入 Better Auth、Clerk、Auth0。
2. **帳號與憑證拆開。** `users` 只留身分；密碼、Passkey、OpenID 各自成表。
3. **三種登入方式，一種 session。** 密碼、Passkey、OpenID 驗證成功後，都只對上 `users.id`，再發同一個 `fin_tank_session`。
4. **OpenID 只證明身分。** fin-tank 當 Relying Party。外部 IdP 的 token 不取代本站 session。
5. **OIDC 應用層依賴用 `openid-client`。** 不手寫 JWT 驗證，也不把底層 `oauth4webapi` 當業務直接依賴。理由見第 6 節。
6. **保留 `users.id` 與既有帳務資料。** 只重做 auth 相關表。
7. **OpenID 身分鍵是 `(issuer, subject)`。** `sub` 只在同一個 issuer 內唯一。email 只當聯絡資料與快照，不當合併鍵。已驗證帳號不因同 email 自動合併。
8. **SPA API 只接受 session cookie。** 拿掉業務 API 的 session Bearer 與 `X-Fin-Tank-Session`。
9. **MCP OAuth 維持另一套。** 「用 Google 登入」與「MCP Agent 授權」不混用。
10. **這輪不做 Authorization 重寫。** `authorize()`、capability、MCP scope、共享角色維持現況。

---

## 3. 為什麼不換整套函式庫或託管 IdP

| 方案 | 不選的原因 |
|------|------------|
| Better Auth | 能接 D1、Passkey、社群登入，也有 OAuth Provider。但會換掉 `user`／`session`／`account` 表，而帳務表全部 FK 到現有 `users.id`。MCP 已有自建 OAuth 2.1 AS。Passkey 138 已在正式環境驗證；另有 Cloudflare 部署回報 Better Auth Passkey 不穩。 |
| Clerk／Auth0 | 營運可外包，但登入狀態會綁外部服務。帳本 session 應留在本站 D1。 |
| 只加 Google 按鈕、不動 schema | 短期能登入，之後仍卡在 `password_hash NOT NULL` 與 email 當身分鍵。 |

完整度最高，是把已做對的 session、Passkey、信箱驗證、限流收成核心，再把缺的身分模型一次定死。

---

## 4. 目標架構

```mermaid
flowchart TD
  password[Password] --> signIn[驗證登入方式]
  passkey[Passkey] --> signIn
  oidc[OpenID Provider] --> signIn
  signIn --> identity[對上 users.id]
  identity --> issue[issueSession]
  issue --> cookie[fin_tank_session]
  request[後續 SPA API] --> authenticate[authenticate]
  cookie --> authenticate
  authenticate --> principal[user_session Principal]
```

兩層不要混：

| 層 | 職責 | 落點建議 |
|----|------|----------|
| 登入 | 證明你是哪個 `users.id` | `apps/web/functions/lib/authn/signIn/` |
| 請求認證 | 這次請求的 session 是否有效 | `apps/web/functions/lib/authn/authenticate.ts` |

之後 Authorization 只吃 `authenticate()` 回傳的 Principal。Handler 不再自己拆 cookie／Bearer。

建議保留、不推倒重來：

- 本站 `users.email_verified=1` 才發 session。密碼註冊靠本站驗證連結；允許清單內的 OpenID 可用 IdP 的布林 `email_verified=true` 承認該信箱
- Passkey／WebAuthn 138 的 RP／Origin、UV、challenge 單次消耗、counter、限流
- `REGISTER_MODE` 與註冊邀請
- 登入／註冊／重設密碼限流
- Opaque session token，D1 只存 hash
- Cookie：`HttpOnly`、`SameSite=Lax`、HTTPS 時加 `Secure`
- MCP 繼續走既有 OAuth Bearer，不改吃 session cookie

---

## 5. 資料模型

D1 仍是真相。`users.id` 保留，避免帳本、共享成員、MCP grant 搬家。

### 5.1 `users`

只留身分：

| 欄位 | 說明 |
|------|------|
| `id` | 既有主鍵，不重發 |
| `email` | 聯絡與顯示用，不當 OpenID 穩定鍵 |
| `nickname` | 顯示名 |
| `email_verified` | 本站是否承認這個 email。與 IdP ID token 的 `email_verified` 分開存、分開判斷 |
| `status` | `active`／`disabled` |
| `created_at` | 建立時間 |

拿掉 `password_hash`。

### 5.2 憑證

| 表 | 用途 |
|----|------|
| `user_password_credentials` | 可有可無。沒有這列就是無密碼帳號。存雜湊與算法參數 |
| `user_passkeys` | 沿用 138，繼續掛 `user_id` |
| `user_federated_identities` | OpenID 穩定鍵 `(issuer, subject)`，外加當時 email 快照與綁定時間。`(issuer, subject)` 全域唯一，一筆只屬於一個 `users.id` |
| `sessions` | 升級：`last_seen_at`、裝置摘要、絕對期限、閒置逾時、`authenticated_at` |
| `oidc_login_states` | `state`、`nonce`、PKCE verifier、redirect、期限、單次消耗 |
| `oidc_pending_links` | 已驗證帳號撞號後，記住剛完成的 `(issuer, subject)`。綁同一瀏覽器的 HttpOnly cookie、短效、單次消耗 |
| `auth_audit_events` | 登入成功／失敗、登出、session 撤銷、綁定／解除、改密碼。失敗不記密碼 |

OpenID 登入用完即可丟 IdP access／refresh token，除非之後要代打該 IdP 的 API。

### 5.3 密碼雜湊

Workers 正式環境的 Web Crypto PBKDF2 上限是 100,000 次，到不了 OWASP 建議的 600,000。重寫時改用：

1. 優先評估 WASM Argon2id
2. 否則用 `nodejs_compat` 的 scrypt

若仍留舊 PBKDF2 資料，登入成功後透明重雜湊。若接受重設密碼，可直接切新算法。

---

## 6. OpenID 函式庫：為什麼不是直接用 `oauth4webapi`

先前口頭方案只說「協定層用現成函式庫，例如 `oauth4webapi`」。那是舉例，不是最終選型。寫進本檔前重新對過之後，**應用層應依賴 [`openid-client`](https://github.com/panva/openid-client) v6**。

### 6.1 兩者關係

兩者作者都是 panva。`oauth4webapi` 不是 `openid-client` 的後繼者。

| 套件 | 定位 | 現行版本（2026-12 查） |
|------|------|------------------------|
| [`oauth4webapi`](https://github.com/panva/oauth4webapi) | 底層 OAuth 2.1／OIDC／FAPI 工具。每個請求、每個 response processor 都要自己串 | 3.8.9，零依賴 |
| [`openid-client`](https://github.com/panva/openid-client) | 給應用當 Relying Party 的高階客戶端。v6 內部依賴 `oauth4webapi` 與 `jose` | 6.9.1 |

維護者在 [oauth4webapi discussion #95](https://github.com/panva/oauth4webapi/discussions/95) 寫明：`oauth4webapi` 是給 `openid-client` 這類框架用的底層；應用不該自己重做 OAuth 基本步驟。v6 之後，`openid-client` 已改吃 Web Crypto 與 Fetch，官方支援 Cloudflare Workers。

### 6.2 為什麼 fin-tank 選 `openid-client`

fin-tank 要的是「用 Google 等 OpenID 證明使用者是誰」，不是自己做一套 OAuth 框架。

`openid-client` 已提供：

- Discovery（`/.well-known/openid-configuration`）
- Authorization Code + PKCE
- `authorizationCodeGrant()`：換票，並檢查 ID token 的 `iss`、`aud`、`exp`、`iat`、`nonce`
- `state`／PKCE helper
- 官方 OIDC RP 認證（Basic RP、FAPI 1.0、FAPI 2.0）

直接用 `oauth4webapi` 也能做對，但 discovery 快取、callback 參數處理、ID token claims 組裝、錯誤分類都要自己接。漏一步就是安全問題。完整度最高的做法，是用已經把這些步驟收成 RP 流程的那一層。

本站仍要自己做、函式庫不會代勞的部分：

- 把 `state`、`nonce`、PKCE verifier 存進 D1 或短效 HttpOnly cookie，並單次消耗
- 對上或建立 `users.id`
- 帳號連結與 `REGISTER_MODE`
- 發本站 session
- 強制 `enableNonRepudiationChecks()`，即使 ID token 是從 TLS token endpoint 回來，也驗 JWKS 簽章。規格允許此時省略簽章檢查，本專案不省略

### 6.3 不選的其他套件

| 套件 | 原因 |
|------|------|
| 直接依賴 `oauth4webapi` | 能跑在 Workers，但是底層積木。適合寫框架，不適合當本站登入流程的直接 API |
| Arctic | 輕量、provider 多。ID token 只 decode，不驗簽章、`iss`、`aud`、`nonce`。不夠當 OpenID 登入 |
| 只靠 `jose` 驗 JWT | 只能驗 token，不管 discovery、PKCE、state、換票 |
| 手寫 OIDC | 完整度最低，也最容易漏檢查 |

### 6.4 第一期 provider

做成通用 OIDC Relying Party，Google 當第一個 provider。Apple／Microsoft 之後加 issuer、client id、secret 即可。

Issuer 必須來自本站設定的允許清單。不可讓使用者自填 discovery URL。

`sub` 不可單獨當鍵。Google 的 `sub` 與其他 IdP 的 `sub` 可以撞字串；查詢與唯一約束都必須是 `(issuer, subject)`。Google 帳號可掛多個信箱，ID token 的 `email` 也可能隨主信箱改變，所以 email 不能拿來認人。IdP 之後若改回新的 email，也不自動改本站 `users.email`。

流程固定：

1. 產生 `state`、`nonce`、PKCE
2. 導向允許清單內的 IdP
3. callback 核對 `state`，單次消耗 login state
4. `openid-client` 換票並驗證 ID token
5. 只接受布林值 `email_verified === true`。缺欄位、字串、`false` 都拒絕
6. 用 `(issuer, subject)` 找帳號，再走第 7.2 節連結／註冊規則
7. 只有規則允許時才 `issueSession(userId)`

---

## 7. 登入與帳號規則

### 7.1 保留的現有能力

- Email＋密碼
- 信箱驗證、重寄驗證信。現況寄的是一小時有效的驗證連結，不是驗證碼
- 忘記／重設密碼。無密碼帳號的規則見第 7.5 節
- 註冊邀請與 `REGISTER_MODE`（`open`／`invite`／`closed`）
- Passkey 登入與設定頁管理
- 未驗證信箱不能拿 session
- 登入失敗維持泛用錯誤，避免帳號列舉

### 7.2 帳號連結

認人順序固定：

1. 先查 `(issuer, subject)`。
2. 沒綁過，才看 IdP 這次回來的 email。
3. email 只決定「要不要提示撞號／接管／開新帳」，不直接等於某個 `users.id`。

| 情況 | 行為 |
|------|------|
| 未登入，`(issuer, subject)` 已綁，帳號 `active` 且本站信箱已驗證 | 登入該 `users.id` |
| 未登入，`(issuer, subject)` 已綁，但帳號停用或本站信箱未驗證 | 拒絕，維持泛用錯誤 |
| IdP 的 `email_verified` 不是布林 `true` | 拒絕，不開帳、不綁定、不接管，也不改走「先開帳再寄本站驗證信」 |
| 未登入，全新 `(issuer, subject)`，email 也沒人用 | 走 `REGISTER_MODE`。`invite`／`closed` 不能靠 OpenID 偷偷開新帳。允許清單內的 IdP 已驗證該 email 時，本站直接設 `email_verified=1`，不必再寄一次驗證信 |
| 未登入，email 撞上**已驗證**本站帳號 | 不自動合併，也不發 session。完成 IdP 驗證後，要求先用原本方式登入；登入成功才把這次的 `(issuer, subject)` 綁上去。不必再寄驗證信。畫面只說請先用原本方式登入以完成綁定，不列出對方有哪些登入方式 |
| 未登入，email 對不上任何本站帳號 | 不當成舊帳。可能是 Google 改了主信箱或回了另一個別名。若要接到舊帳，先登入本站，再到設定頁綁定 |
| 未登入，email 撞上**未驗證**本站帳號 | 接管這個空殼：同一筆交易內確認仍是未驗證，作廢舊密碼、Passkey、未消耗驗證 token，綁上這次的 `(issuer, subject)`，把本站信箱標成已驗證，然後才發 session。不必再寄驗證信。若交易當下已變成已驗證，改走「先用原本方式登入再綁定」 |
| 已登入，設定頁綁定 OpenID | 允許。要先通過第 7.3 節 step-up。IdP email 可以和本站 email 不同，只存快照，不自動改 `users.email`。兩邊 email 不同時，畫面要列出兩個地址並再確認。綁定成功後撤銷其他 session |
| 已登入，這個 `(issuer, subject)` 已綁在另一個本站帳號 | 拒絕，避免把兩個帳本併成一個 |
| 解除登入方式 | 至少留一種可登入方式，避免鎖死 |

未驗證註冊要有過期。過期清掉後，該 email 視同全新，再走 `REGISTER_MODE`。過期時長留到第 2 刀 `authn-oidc` 的 clarify 再定。現況驗證信 token 是 1 小時，但未驗證的 `users` 列本身不會過期。

已驗證帳號撞號後的「先登入再綁定」，要用 `oidc_pending_links` 記住剛完成的 `(issuer, subject)`。這張票綁在同一個瀏覽器的 HttpOnly cookie，短效、單次消耗，避免使用者登入後還要再走一次 IdP，也避免共用電腦上 A 完成 Google、B 登入本站後誤綁。

密碼繼續當一等公民，但允許無密碼帳號。

### 7.2.1 本站驗證信何時要寄

本站 `users.email_verified` 與 IdP 的 `email_verified` 分開處理。

| 情況 | 本站驗證信 |
|------|------------|
| 密碼註冊、重寄驗證 | 要寄。點過連結才設 `users.email_verified=1` |
| 改本站 email | 要對**新**地址寄驗證連結 |
| 允許清單內的 OpenID 開新帳 | 不寄。IdP 布林 `email_verified=true` 即可承認該信箱 |
| 接管未驗證空殼 | 不寄。接管成功即標成已驗證，舊驗證連結立刻失效 |
| 已驗證帳號撞號後先登入再綁定 | 不寄 |
| 已登入後設定頁綁定 | 不寄 |

只有允許清單裡的 issuer，才能用 IdP 的 `email_verified=true` 直接把本站標成已驗證。第一期清單只有 Google。

### 7.3 Session

- 絕對期限可維持 30 天，另加閒置逾時
- 設定頁可列出裝置、撤銷單一 session、登出其他裝置
- 改密碼、重設密碼、解除 Passkey／OpenID、綁定 OpenID、新增密碼、新增 Passkey 時，撤銷其他 session
- 每次 `authenticate()` 重查 `status=active` 且 `email_verified=1`
- 狀態改變的 cookie 請求檢查 `Origin`
- 高風險操作要近期登入或再一次 Passkey：匯出、改信箱、撤銷全部 Agent、解除最後一種登入方式、綁定 OpenID、新增密碼、新增 Passkey

### 7.4 拿掉的通道

- 業務 API 不再接受 session token 當 `Authorization: Bearer`
- `X-Fin-Tank-Session: token` 一併移除
- 原生 App 已不在產品範圍

### 7.5 安全約束

1. **IdP `email_verified` 是聲明。** 它代表該 IdP 驗證過這個 email，不代表此刻仍收得到信。第一期只信任允許清單內的 Google。
2. **只接受布林 `true`。** 缺欄位、字串 `"true"`／`"false"`、`false` 都當未驗證。
3. **未驗證空殼接管必須原子。** 交易內確認仍是 `email_verified=0`，並作廢舊密碼、Passkey、未消耗驗證 token。舊驗證連結不能再把帳號啟成原本那組密碼的主人。
4. **綁定與新增登入方式是高風險操作。** 被偷的 session 不能直接加上攻擊者的 Google、密碼或 Passkey。
5. **pending link 綁瀏覽器。** HttpOnly、短效、單次消耗。
6. **不合併兩個本站帳本。** `(issuer, subject)` 已屬於另一個 `users.id` 時只拒絕。
7. **無密碼帳號不能被忘記密碼默默加上密碼。** 若要把重設密碼當復原手段，必須寫成明確的「新增密碼」：帳號須已驗證，成功後撤銷其他 session。未驗證帳號不能靠重設密碼啟用。
8. **不因 IdP 回傳新 email 就改 `users.email`。** 改本站聯絡信箱走改信箱流程，並驗證新地址。
9. **撞號提示避免多洩漏。** Google 驗證成功後可以要求先用原本方式登入，但不列出對方有密碼或 Passkey。
10. **issuer 只來自允許清單。** 禁止使用者自填 discovery URL，避免假 IdP 與內網請求。
11. **OpenID 開新帳仍走 `REGISTER_MODE`。** 接管未驗證空殼不是開新帳；該列若當初消耗過邀請，邀請維持已消耗。
12. **Google 或其他 IdP 改主信箱，不自動改本站 email，也不因此改綁到另一個 `users.id`。**

---

## 8. 刻意不做

- 不把 session 改成前端可讀 JWT
- 不讓 Google session 取代 `fin_tank_session`
- 不把 MCP OAuth 和 OpenID 登入混成同一套
- 這輪不重做 `authorize()`、共享角色、MCP scope
- 不做管理後台
- 不把 IdP refresh token 當本站登入狀態

---

## 9. 落地順序

即使接受 0 到 1，仍拆成可單獨上線的 Spec Kit，不開 mega-spec。

| 刀 | 主題 | 產出 |
|----|------|------|
| 1 | `authn-identity` | 新 schema、密碼憑證分表、session 升級、`authenticate()`、拿掉 session Bearer。OpenID 表與 `issueSession` 接口先留好 |
| 2 | `authn-oidc` | `openid-client`、允許清單內的 OpenID 登入、第 7.2／7.2.1／7.5 節帳號連結與驗證、未驗證註冊過期、pending link、設定頁 |
| 3 | `authn-session-ops` | 裝置列表、step-up（含綁定與新增登入方式）、CSRF `Origin`、登入稽核 |
| 之後 | Authz | 再接 [`authn-authz-rewrite.md`](authn-authz-rewrite.md) 的授權層 |

第 1 刀就要讓三種登入方式都能走到同一個 `issueSession`。第 2 刀不應再拆一次 `users`。第 2 刀若做設定頁綁定，必須同時做綁定用的 step-up，不能等到第 3 刀才補。第 3 刀再補裝置列表與完整 session 操作。

---

## 10. 憲法對齊

| 原則 | 本設計 |
|------|--------|
| I 文件／CHANGELOG | 真正落地進 `main` 時再寫 CHANGELOG。本審查稿本身不是產品行為變更 |
| II FSD／`#fn/` | Authn 放 `functions/lib/authn/`，不進 finance store |
| III 領域邊界 | 不改共享角色，不把結算寫進個人水箱 |
| V D1 為真相 | 身分、憑證、session、OIDC state、稽核都讀寫 D1 |
| VII 重大變更才停審 | Auth schema 重做屬重大決策，實作前必須 Spec Kit 並經 review |

不新增 `docs/plans/`。

---

## 11. Review 結論

2026-12-24 已確認：

1. 同意本站自建完整 Authentication，不導入 Better Auth／Clerk／Auth0。
2. 既有帳務資料與 `users.id` 保留，只重做 auth 表。
3. OpenID 第一期做通用 OIDC，並先接 Google。
4. 密碼登入繼續當一等公民，並允許無密碼帳號。
5. 帳號連結依第 7.2 節：身分鍵是 `(issuer, subject)`；已驗證帳號不因同 email 自動合併；未驗證空殼可被已驗證 IdP email 接管；設定頁綁定允許 email 不同，但要確認。
6. OIDC 應用層依賴採用 `openid-client`，不直接用 `oauth4webapi`。
7. 本檔路徑 `specs/authn-rewrite.md` 可接受。
8. `email_verified` 依第 7.2.1 節：密碼註冊與改本站 email 要收本站驗證連結；允許清單內的 OpenID 開新帳、接管、綁定不重複寄。
9. 第 7.5 節安全約束一併採用。

尚未進入 Spec Kit。若這份改稿沒有新的異議，下一步才對第 1 刀 `authn-identity` 跑 `specify`。

---

## 12. 下一步

1. Review 本檔。已完成，結論見第 11 節。
2. 依意見改稿。已寫入。
3. 你確認這份改稿後，對第 1 刀 `authn-identity` 跑 Spec Kit：`specify → clarify → plan → tasks → analyze`。
4. Analyze 通過後才 implement。Orca 上 `project-implementer` 若仍 live，由 coordinator 派發。

規劃與本審查稿：**local**（coordinator）。尚未派發 implementer／checker／reviewer。
