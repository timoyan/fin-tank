# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary user is one person keeping their own books: tanks, daily transactions, loans, and personal holdings. They sometimes invite a small circle into a shared ledger (共享帳本) or a shared investment book (共享投資簿).

The job is to know where money sits and what this month did. Shared splits stay out of personal tanks.

No other audience was confirmed.

## Product Purpose

fin-tank is that person's finance app. Success is a clear picture of where money sits and what this month did, with occasional shared books that do not rewrite personal tanks.

This record covers the responsive web app. Desktop is 768px and up. The Expo phone client is a separate surface and is outside this file.

## Positioning

A neighboring spending tracker could not truthfully copy this: the person writes on the device, and those books sync across their devices, including the web app and the phone. That continuity is the difference. The tank model is how the books work; it is not the claim.

## Operating Context

The signed-in person uses four web workspaces:

- 總覽 (`/dashboard`) answers where money sits and what this month did.
- 個人 (`/personal`) holds tanks, loans, personal holdings, and the daily transaction stream (交易流水).
- 共享 (`/share`) holds the shared ledger and the shared investment book.
- 排程 is its own workspace on desktop (`/schedule`). On a narrow screen it sits under 更多.

Writing happens on the device. Sync carries that user's books to Cloudflare and across devices when a network is available. Sign-in is email and password, one user per session.

## Capabilities and Constraints

Confirmed:

- Personal tanks with balances, a daily transaction stream, loans, and personal holdings.
- Occasional shared ledger and shared investment book. Shared splits are not posted into personal tanks.
- Local-first use: the signed-in person can read and write on the device, then sync those books across the web app and the phone.
- The interface stays Traditional Chinese. These user-facing names stay: 水箱, 交易流水, 共享帳本, 共享投資簿.

Present in the current app and docs, and not confirmed as binding for future design:

- Whether bank-statement OCR and voice or paste-to-draft entry must stay absent.
- Whether dashboard totals must keep rolling up to TWD, and whether exact decimal arithmetic is a product lock.
- Whether Ark UI semantics and 44×44px touch targets are a product requirement.

No pricing, licensing, or public-launch claims were confirmed.

## Brand Commitments

The product name is fin-tank. User-facing vocabulary is the Traditional Chinese set above. No voice, logo lockup, or visual identity was made binding in this interview.

## Evidence on Hand

- Product behavior: `docs/requirements.md`, `docs/glossary.md`, `docs/roadmap.md`, and the root `README.md`.
- The web app lives in `apps/web`. Documented local entry is `http://127.0.0.1:8788` after the dev server starts.
- No testimonials, case studies, press, pricing, or licensing assets were provided. Do not fabricate them.
- `test@example.com` is a local developer fixture, not a customer.

## Product Principles

1. The person's own books come first. Shared books are occasional, not the home job.
2. Shared activity does not rewrite personal tanks.
3. Writing on the device and syncing across devices is the difference. Keep that path intact.
4. The interface stays Traditional Chinese, and the names 水箱, 交易流水, 共享帳本, and 共享投資簿 stay stable.
5. Success is answering where money sits and what this month did.
