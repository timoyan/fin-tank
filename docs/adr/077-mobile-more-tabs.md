# ADR 077: Mobile more tabs

**Date**: 2026-09-27
**Status**: Accepted

## Context

Mobile 「更多」 used nested list → page → back-header navigation (`/more/*`), inconsistent with personal/share `.ft-subnav` tabs and awkward vs desktop drawers.

## Decision

1. **Single route `/more`** with `?tab=account|schedule|settings|rates` (default/invalid → `account`).
2. **`.ft-subnav` tabs**: 帳號｜排程｜設定｜匯率; account tab shows identity + logout.
3. **Drop** `.ft-more-page-header` / `.ft-more-back` when embedded as tab panels.
4. **Update** `mapLocationForViewport` for bidirectional desktop↔mobile mapping; tokens only.

## Consequences

- **Positive**: More workspace matches personal/share navigation; deep links via query.
- **Negative**: Old `/more/*` nested routes must redirect/map carefully for bookmarks.
