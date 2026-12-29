# Feature Specification: Shared mail Worker

**Feature ID**: `087-mail-worker`  
**Status**: Implemented  
**Date**: 2026-09-19  

---

## 1. Overview & Requirements

Shared Cloudflare Worker (`apps/mail` / `fin-tank-mail`) equipped with Cloudflare Email Sending (`send_email` binding named `EMAIL`). Pages cannot bind `send_email` directly; internal Fin Tank backends call this Worker over HTTP to send transactional email with purpose-specific From addresses.

### Functional Requirements
- **FR-001**: System provides a shared transactional mail service that Fin Tank backends call to send email, independent of Pages `send_email` bindings.
- **FR-002**: The mail service sends using Cloudflare Email Sending with an onboarded DNS domain (e.g. `example.com`).
- **FR-003**: Callers identify a send **purpose**; the service maps each purpose to a configured From address.
- **FR-004**: Purpose `password_reset` is supported and wired so web forgot-password delivery works in production when configured.
- **FR-005**: The contract allows additional purposes (including reserved `registration`) with separate From configuration without modifying password-reset logic.
- **FR-006**: Callers supply recipient, subject, and text body (HTML optional); the service does not alter or invent password-reset links.
- **FR-007**: Unauthenticated or wrongly authenticated callers are rejected (HTTP 401).
- **FR-008**: Auth, validation, and configuration failures are distinct from provider delivery failures (502) in operator logs; end-user forgot-password responses remain generic success.
- **FR-009**: Web forgot-password calls the mail Worker instead of relying on a Pages-native `EMAIL` binding.
- **FR-010**: Native Expo mail flows, marketing/bulk mail, and inbound routing are out of scope.
- **FR-011**: Registration email product copy and triggers are out of scope for this feature (contract/extension point only).

---

## 2. Data Model

Runtime configuration, environment bindings, and request/response payloads (no D1 tables).

### MailPurpose
| Value | From Environment Variable | Status |
|---|---|---|
| `password_reset` | `FROM_PASSWORD_RESET` | Required for this feature |
| `registration` | `FROM_REGISTRATION` | Reserved for future feature |

### SendRequest (POST /send)
| Field | Type | Required | Description |
|---|---|---|---|
| `purpose` | string | yes | Must be a recognized purpose (`password_reset`, `registration`) |
| `to` | string | yes | Recipient email address (must contain `@`) |
| `subject` | string | yes | Non-empty email subject |
| `text` | string | yes | Plaintext email body |
| `html` | string | no | Optional HTML email body |

### SendResult
| Outcome | HTTP Status | Response Body | Description |
|---|---|---|---|
| Success | 200 | `{"ok": true, "messageId": "<id>"}` | Email accepted by provider |
| Bad Auth | 401 | `{"error": "Unauthorized"}` | Missing or incorrect Bearer secret |
| Bad Request | 400 | `{"error": "<details>"}` | Invalid JSON, missing fields, unknown purpose, or unconfigured From |
| Provider Failure | 502 | `{"error": "Email provider failure"}` | Upstream provider error or unavailable binding |

### Environment Variables & Secrets
| Name | Scope | Role |
|---|---|---|
| `MAIL_SEND_SECRET` | Worker secret & Pages secret | Shared secret for Bearer caller authentication |
| `MAIL_WORKER_URL` | Pages environment variable | Base URL of `fin-tank-mail` (no trailing slash) |
| `FROM_PASSWORD_RESET` | Worker environment variable | e.g. `fin-tank-password@example.com` |
| `FROM_REGISTRATION` | Worker environment variable | e.g. `noreply@example.com` (optional until registration mail ships) |
| `EMAIL` | Worker binding | Cloudflare `send_email` binding |

---

## 3. API Contracts

### `POST /send`
- **Worker**: `fin-tank-mail`
- **Header**: `Authorization: Bearer <MAIL_SEND_SECRET>`
- **Content-Type**: `application/json`

**Sample Request**:
```json
{
  "purpose": "password_reset",
  "to": "user@example.com",
  "subject": "Fin Tank 重設密碼",
  "text": "請在一小時內開啟此連結重設 Fin Tank 密碼：\nhttps://.../reset-password?token=...\n\n若你沒有申請，請忽略此信。",
  "html": "<p>請在一小時內開啟此連結重設 Fin Tank 密碼：</p><p><a href=\"https://.../reset-password?token=...\">https://.../reset-password?token=...</a></p><p>若你沒有申請，請忽略此信。</p>"
}
```

**Health Check**:
- `GET /` → `200 OK` (`"fin-tank-mail: transactional mail worker"`)

---

## 4. Architecture & ADR Link

- **ADR**: [`docs/adr/087-mail-worker.md`](../docs/adr/087-mail-worker.md)
- **Code Layout**:
  - `apps/mail/src/index.ts`: Worker entry point (`GET /`, `POST /send`)
  - `apps/mail/src/send.ts`: Request validation, purpose-to-From routing, and `env.EMAIL.send` execution
  - `apps/mail/src/auth.ts`: Bearer token validation
  - `apps/mail/src/purposes.ts`: Purpose enum and From address resolution
  - `apps/web/functions/lib/passwordReset.ts`: Pages caller integration via HTTP fetch to `${MAIL_WORKER_URL}/send`
