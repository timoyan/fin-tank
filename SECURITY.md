# Security Policy

> 🇹🇼 繁體中文摘要請見文末「[繁體中文摘要](#繁體中文摘要)」。

## Supported Versions

Security updates are maintained and provided only for the **`main` branch**.

| Branch / Version | Supported |
| --- | --- |
| `main` | ✅ Yes |
| Older versions / branches | ❌ No |

---

## Reporting a Vulnerability

If you discover a security vulnerability in `fin-tank`, **please do not open a public GitHub Issue**.

Report it privately via GitHub **Private Vulnerability Reporting / Security Advisories** (`Security` → `Report a vulnerability`), and include as much of the following as possible:

- Vulnerability type and affected files / API endpoints
- Reproduction steps or proof of concept (PoC)
- Potential impact and suggested remediation (if any)

This project is maintained on a **best-effort** basis with no guaranteed SLA, but reports will be acknowledged and triaged as promptly as possible while keeping the reporter informed.

---

## Key Security Boundaries

When auditing or reporting issues, pay particular attention to these boundaries:

- **Authentication & Sessions**: Sign-in, password hashing (`scrypt`), cookie/session lifecycle, and Step-Up re-authentication for sensitive actions.
- **Passkey (WebAuthn) & Google OIDC**: Strict allowlisting for `WEBAUTHN_RP_ID` / `WEBAUTHN_EXPECTED_ORIGINS`, OIDC state/nonce checks, and callback origin validation.
- **OAuth 2.1 & MCP Grants**: Granular scope enforcement, tank and ledger resource scoping, token revocation, and audit logging.
- **Shared Ledger & Shared Portfolio Book Isolation**: Membership permission checks, cross-user / cross-ledger data isolation, and private receipt image access control.
- **D1 & R2 Access**: Server-side parameterized queries (SQL injection prevention), and private R2 buckets accessed strictly through authorized Pages Functions.

---

## 繁體中文摘要

- **支援版本**：目前僅維護並提供安全性更新給 **`main` 分支**；其他歷史版本或分支不支援。
- **漏洞通報方式**：發現任何安全漏洞時，**請勿開啟公開 GitHub Issue**；請透過 GitHub **Private Vulnerability Reporting / Security Advisories**（`Security` → `Report a vulnerability`）私下通報，並附上漏洞類型、受影響檔案／API、重現步驟（PoC）與潛在影響。本專案以 **best-effort（盡力而為）** 方式回應與排程修補，不保證固定 SLA，但會盡快確認並回覆。
- **主要安全邊界**：認證與 Session／Step-Up 步進驗證、Passkey (WebAuthn) 與 Google OIDC 白名單及 origin 驗證、OAuth 2.1／MCP 細粒度授權與稽核、共享帳本與共享投資簿成員隔離與收據存取控制、以及 D1 參數化查詢與非公開 R2 存取保護。
