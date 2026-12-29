# 安全性政策（Security Policy）

## 支援版本（Supported Versions）

目前僅維護並提供安全性更新給 **`main` 分支**。

| 分支／版本 | 是否支援 |
| --- | --- |
| `main` | ✅ 支援 |
| 其他歷史版本／分支 | ❌ 不支援 |

---

## 通報安全漏洞（Reporting a Vulnerability）

如果你在 `fin-tank` 發現任何安全漏洞，**請勿開啟公開的 GitHub Issue**。

請透過 GitHub 的 **Private Vulnerability Reporting / Security Advisories**（`Security` → `Report a vulnerability`）私下通報，並在報告中盡可能附上：

- 漏洞類型與受影響的檔案／API 端點
- 重現步驟或概念驗證（PoC）
- 潛在影響範圍與建議修補方式（若有）

本專案由維護者以 **best-effort（盡力而為）** 方式回應與評估修補時程，不保證固定 SLA，但我們會盡快確認並與通報者保持聯繫。

---

## 主要安全邊界（Security Boundaries）

回報或稽核時，請特別留意以下關鍵邊界：

- **認證與工作階段（Auth / Session）**：登入、密碼雜湊、Cookie／Session 生命週期、敏感操作 Step-Up 步進驗證。
- **Passkey (WebAuthn) 與 Google OIDC**：`WEBAUTHN_RP_ID`／`WEBAUTHN_EXPECTED_ORIGINS` 嚴格白名單、OIDC state／nonce 與 callback origin 驗證。
- **OAuth 2.1 與 MCP 授權（Grants）**：細粒度 scope 檢查、水箱與帳本資源範圍限縮、token 撤銷與稽核紀錄。
- **共享帳本與共享投資簿隔離**：成員權限驗證、跨使用者／跨帳本資料隔離、非公開收據圖存取控制。
- **D1 與 R2 存取**：伺服器端參數化查詢、避免 SQL 注入、R2 bucket 維持非公開並透過 Pages Functions 授權存取。

---

## English Summary

- **Supported version**: Only the `main` branch receives security updates.
- **How to report**: Please do **not** open a public GitHub issue for security vulnerabilities. Use **GitHub Private Vulnerability Reporting / Security Advisories** (`Security` → `Report a vulnerability`) instead.
- **Key security boundaries**: Auth/session & Step-Up verification, Passkey (WebAuthn) & Google OIDC, OAuth 2.1 / MCP grants & scopes, shared ledger / portfolio isolation, and D1 / R2 access control.
- **Response**: Maintained on a best-effort basis; there is no guaranteed SLA, but reports will be acknowledged and triaged as promptly as possible.
