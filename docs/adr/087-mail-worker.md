# ADR 087: Shared transactional mail Worker

**Date**: 2026-09-19  
**Status**: Accepted  

## Context
Production Cloudflare Pages cannot use the `send_email` binding. As a result, the web application's forgot-password flow (086) generated reset tokens in D1 but could not deliver email. Furthermore, future flows (such as registration confirmations or shared service notifications) require transactional email capabilities with purpose-specific sender addresses on an onboarded DNS domain (e.g. `example.com`).

## Decision
1. **Dedicated Mail Worker (`apps/mail` / `fin-tank-mail`)**: Implement an ancillary Worker holding the Cloudflare Email Sending (`send_email` named `EMAIL`) binding, following the pattern of `apps/presence`.
2. **Caller Authentication**: Authenticate internal backends using a shared secret via `Authorization: Bearer <MAIL_SEND_SECRET>` on `POST /send`. Browsers never hold this secret.
3. **Purpose-to-Sender Routing**: Callers supply a `purpose` attribute. The Worker maps each purpose to an environment variable (`password_reset` → `FROM_PASSWORD_RESET`, `registration` → `FROM_REGISTRATION`). If a purpose is unknown or its From address is unconfigured, the Worker rejects the send with HTTP 400 without falling back to another sender.
4. **Transport Separation**: Callers own message content (subject, text, html). The Worker acts purely as an authenticated transport router and does not manage templates or invent reset links.
5. **Pages Integration**: Pages `#fn/passwordReset` fetches `${MAIL_WORKER_URL}/send` with `MAIL_SEND_SECRET`. If unconfigured or if the mail service fails, forgot-password logs the failure and preserves the generic success response to prevent account enumeration.

## Consequences
- **Positive**: Unblocks production password-reset email delivery; reusable for future registration and shared services without duplicating Cloudflare email credentials; clean security boundary with no browser exposure.
- **Negative**: Requires separate deployment of `fin-tank-mail` and secret/var configuration in Cloudflare before email will send.
